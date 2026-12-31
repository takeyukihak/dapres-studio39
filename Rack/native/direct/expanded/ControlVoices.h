// SPDX-License-Identifier: AGPL-3.0-only
// Audition oscillator derived from Sources.h, GPL-3.0-or-later.

#pragma once
#include "Pair.h"
#include "gen/stages.h"
#include "gen/frames.h"
#include "gen/streams.h"
#include "gen/tides.h"
#include "gen/tides2.h"
#include "gen/yarns.h"

namespace rack::direct {
namespace unpatched {
template<class T, auto Start, auto Free, auto Initialize, auto Controls, auto Init, auto Run>
struct Voice : Kernel<T,Start,Free> {
    using Base=Kernel<T,Start,Free>;
    lead::Clock clock;
    unsigned in=0;
    std::array<double,48> volts{};
    std::array<double,5> v{};
    Voice(std::array<double,5> initial):v(initial){
        this->call([](auto* p){Initialize(p);return 0u;});
        this->controlPtr=this->index(this->call(Controls),16);
        in=this->index(this->call(Init),1);
    }
    void reset() noexcept {Base::reset();clock={};volts.fill(0.);}
    template<size_t N> void controls(const std::array<float,N>& a) noexcept {
        std::copy_n(a.data(),N,this->mem+this->controlPtr);
    }
    unsigned block(double bpm,double a) noexcept {
        const bool hit=clock.step(bpm),gate=clock.beat<.45;
        return this->output(this->call([this,a,gate,hit](auto* p){
            return Run(p,52.f,float(a),float(v[1]),float(v[2]),float(v[3]),0,gate,hit);
        }),48);
    }
};
}
#define RACK_PANEL(id) unpatched::Voice<w2c_##id,wasm2c_##id##_instantiate,wasm2c_##id##_free,w2c_##id##_0x5Finitialize,w2c_##id##_controls,w2c_##id##_init,w2c_##id##_run>
struct StageVoice final : RACK_PANEL(stages) {
    StageVoice():Voice({.26,.27,.62,.27,.45}){
        index(in*4,20);index(controlPtr*4,18);prepared();
    }
    void render(double bpm) noexcept {
        controls(std::array<float,18>{1,0,0,0,0,0,0,2,0,0,0,0,0,0,0,float(bpm),0,0});
        const float patch[]={6,0,8,float(v[0]),.1f,0,float(v[1]),.3f,0,.18f,.6f,6,float(v[2]),.1f,0,float(v[3]),.3f,8,.26f,.5f};
        std::copy_n(patch,20,mem+in);
        const auto q=block(bpm,v[0]);
        if(!good()){volts.fill(0.);return;}
        for(unsigned i=0;i<48;i++)volts[i]=8.*mem[q+i];
    }
};
struct FrameVoice final : RACK_PANEL(frames) {
    double ms=0.;
    FrameVoice():Voice({.33,.7,.45,.43,.28}){
        constexpr float a=float(20000./65535.);
        constexpr float keys[]={0,1,a,0,0,1.f/3.f,0,1,a,0,2.f/3.f,0,0,1,a,1,a,0,0,1};
        const auto key=index(call(w2c_frames_keyPtr),20);
        std::copy_n(keys,20,mem+key);
        call([](auto* p){w2c_frames_keys(p,4);return 0u;});
        prepared();
    }
    void reset() noexcept {Voice::reset();ms=0.;}
    void render(double bpm) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,16>{1,1,1,1,0,0,0,0,.84f,.5f,0,.43f,0,1,0,1});
        const auto position=v[0]+v[1]*.5*std::sin(6.283185307179586*(bpm/112.*ms*(.00008+.001*v[2])));
        ++ms;
        const auto q=block(bpm,std::clamp(position,0.,1.));
        if(!good()){volts.fill(0.);return;}
        for(unsigned i=0;i<48;i++)volts[i]=5.*mem[q+i];
    }
};
struct StreamVoice final : RACK_PANEL(streams) {
    double a=0.,b=0.,dc=0.,age=0.;
    std::uint32_t seed=321;
    StreamVoice():Voice({.3,.72,.12,.3,.18}){index(in*4,192);prepared();}
    void reset() noexcept {Voice::reset();a=b=age=dc=0.;seed=321;}
    void render(double bpm) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,16>{0,0,1,0,0,0,0,3,0,0,1,0,0,0,0,1});
        if(clock.beat>=1.)age=0.;
        const double env=.17+.83*std::exp(-age/100.),decay=std::exp(-age/15.);
        const double f=440.*std::pow(2.,-17./12.);
        auto sine=[](double p){return std::sin(6.283185307179586*p);};
        float dry[48];
        for(unsigned i=0;i<48;i++){
            a+=f/48000.;b+=f*1.501/48000.;
            if(a>=1.)a-=1.;
            if(b>=1.)b-=1.;
            seed=1664525u*seed+1013904223u;
            const double x=sine(a),y=sine(b),noise=(seed/2147483648.-1.)*decay;
            dry[i]=mem[in+i]=float(std::clamp((.44*x+.22*y+.14*sine(5*a))*env+noise*.24,-1.,1.));
            mem[in+96+i]=float(std::clamp((.48*y+.26*x)*env+noise*.29,-1.,1.));
        }
        ++age;
        const auto q=block(bpm,v[0]);
        if(!good()){volts.fill(0.);return;}
        for(unsigned i=0;i<48;i++)volts[i]=lead::tap(mem[q+i]*(1.-v[4])+dry[i]*v[4],dc);
    }
};
struct TideVoice final : RACK_PANEL(tides) {
    unsigned jacks=0;
    TideVoice():Voice({.42,.65,.49,.25,.29}){
        index(controlPtr*4,21);jacks=index(call(w2c_tides_tidesJacks),48);prepared();
    }
    void render(double bpm) noexcept {
        controls(std::array<float,21>{0,0,0,2,0,1,0,3,2,0,1,0,0,0,0,0,0,float(bpm),0,0,0});
        block(bpm,v[0]);
        if(!good()){volts.fill(0.);return;}
        std::copy_n(mem+jacks,48,volts.data());
    }
};
struct SlopeVoice final : RACK_PANEL(tides2) {
    SlopeVoice():Voice({.4,.68,.31,.5,.2}){index(controlPtr*4,17);prepared();}
    void render(double bpm) noexcept {
        controls(std::array<float,17>{0,.5f,0,.51f});
        const auto q=block(bpm,v[0]);
        if(!good()){volts.fill(0.);return;}
        std::copy_n(mem+q,48,volts.data());
    }
};
struct MultiVoice final : RACK_PANEL(yarns) {
    double frame=0.,phase=1.,end=0.,tempo=0.;
    bool held=false;
    unsigned cv=0;
    MultiVoice():Voice({.333,.583,.167,.6,.9}){
        index(controlPtr*4,28);
        cv=index(call(w2c_yarns_yarnsState),48*30)+22*48;
        prepared();
    }
    void reset() noexcept {Voice::reset();frame=end=tempo=0.;phase=1.;held=false;}
    void render(double bpm) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,28>{1,0,0,0,0,0,0,32,1,0,0,2,0,0,0,float(v[4])});
        call([this,bpm](auto* p){
            if(!tempo){
                w2c_yarns_yarnsInit(p,4);
                w2c_yarns_yarnsClockPolicy(p,0);
                w2c_yarns_yarnsSet(p,-1,1,unsigned(bpm));
                constexpr unsigned globals[][2]={{2,0},{3,1},{4,7},{5,4},{6,0},{20,0},{21,0}};
                for(auto& item:globals)w2c_yarns_yarnsSet(p,-1,item[0],item[1]);
                for(int i=7;i<19;++i)w2c_yarns_yarnsSet(p,-1,i,0);
                constexpr unsigned part[][2]={{0,0},{48,7},{49,3},{16,2},{17,0},{50,0},{51,0},{52,0},{53,0},{54,0},{55,0},{1,0},{2,127},{3,0},{4,127},{5,2},{18,0},{19,0},{20,2},{21,1},{22,50},{23,0},{24,0},{25,0},{26,0},{33,0},{27,2},{28,0},{29,0},{30,1},{32,6},{31,0}};
                for(auto& item:part)w2c_yarns_yarnsSet(p,0,item[0],item[1]);
                w2c_yarns_yarnsCommit(p,0,0);
                w2c_yarns_yarnsMpe(p,0,48,2,0,0,0);
            }else if(tempo!=bpm)w2c_yarns_yarnsSet(p,-1,1,unsigned(bpm));
            tempo=bpm;
            const double speed=bpm/2880000.;
            for(unsigned i=0;i<48;i++){
                const bool clock=phase>=1.-1e-10;
                if(held&&(clock||frame>=end)){w2c_yarns_yarnsRackEvent(p,i,128,52,0);held=false;}
                if(clock){
                    w2c_yarns_yarnsRackEvent(p,i,144,52,100);held=true;
                    phase=std::max(0.,phase-1.);end=frame+std::round(.45/speed);
                }
                phase+=speed;++frame;
            }
            return w2c_yarns_yarnsRun(p,0);
        });
        if(!good()){volts.fill(0.);return;}
        std::copy_n(mem+cv,48,volts.data());
    }
};
#undef RACK_PANEL
}
