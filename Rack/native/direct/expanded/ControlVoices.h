// SPDX-License-Identifier: AGPL-3.0-only
// Audition oscillator derived from Sources.h, GPL-3.0-or-later.

#pragma once
#include "Pair.h"
#include "Analog.h"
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
    double leftDC=0.,rightDC=0.;
    static double hz(double note) noexcept {return 440.*octaveRatio((note-69.)/12.);}
    void monitor(float* out,unsigned i,double left,double right) noexcept {
        out[2*i]=lead::monitor(left,leftDC);
        out[2*i+1]=lead::monitor(right,rightDC);
    }
    unsigned in=0;
    std::array<double,48> volts{};
    const std::array<double,5> stock;
    std::array<double,5> v{};
    Voice(std::array<double,5> initial):stock(initial),v(initial){
        this->call([](auto* p){Initialize(p);return 0u;});
        this->controlPtr=this->index(this->call(Controls),16);
        in=this->index(this->call(Init),1);
    }
    void reset() noexcept {Base::reset();clock={};volts.fill(0.);leftDC=rightDC=0.;v=stock;}
    template<size_t N> void controls(const std::array<float,N>& a) noexcept {
        std::copy_n(a.data(),N,this->mem+this->controlPtr);
    }
    unsigned block(double bpm,double a,double note=52.,unsigned size=48) noexcept {
        const bool hit=clock.step(bpm),gate=clock.beat<.45;
        return this->output(this->call([this,a,gate,hit,note](auto* p){
            return Run(p,float(note),float(a),float(v[1]),float(v[2]),float(v[3]),0,gate,hit);
        }),size);
    }
};
}
#define RACK_PANEL(id) unpatched::Voice<w2c_##id,wasm2c_##id##_instantiate,wasm2c_##id##_free,w2c_##id##_0x5Finitialize,w2c_##id##_controls,w2c_##id##_init,w2c_##id##_run>
struct StageVoice final : RACK_PANEL(stages) {
    double phase=0.;
    StageVoice():Voice({.26,.27,.62,.27,.45}){
        index(in*4,20);index(controlPtr*4,18);prepared();
    }
    void reset() noexcept {Voice::reset();phase=0.;}
    void render(double bpm) noexcept {process(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {process<true>(bpm,52.,nullptr);return volts[47];}
    void listen(double bpm,double note,float* out) noexcept {process(bpm,note,out);}
    template<bool finalOnly=false>
    void process(double bpm,double note,float* out) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,18>{1,0,0,0,0,0,0,2,0,0,0,0,0,0,0,float(bpm),0,0});
        const float patch[]={6,0,8,float(v[0]),.1f,0,float(v[1]),.3f,0,.18f,.6f,6,float(v[2]),.1f,0,float(v[3]),.3f,8,.26f,.5f};
        std::copy_n(patch,20,mem+in);
        const auto q=block(bpm,v[0],note,out?336:48);
        if(!good()){volts.fill(0.);return;}
        if(!out){
            for(unsigned i=finalOnly?47u:0u;i<48;i++)volts[i]=8.*mem[q+i];
            return;
        }
        const auto freq=hz(note);
        for(unsigned i=0;i<48;i++){
            const double level=mem[q+i];
            double sample=level*.75;
            if(!mem[q+288+i]){
                phase=sources::wrap(phase+freq*std::pow(2.,v[4]*level)/48000.);
                sample=sources::sine(phase)*level*.58;
            }
            monitor(out,i,sample,sample);
        }
    }
};
struct FrameVoice final : RACK_PANEL(frames) {
    double ms=0.;
    std::array<double,4> phase{};
    FrameVoice():Voice({.33,.7,.45,.43,.28}){
        constexpr float a=float(20000./65535.);
        constexpr float keys[]={0,1,a,0,0,1.f/3.f,0,1,a,0,2.f/3.f,0,0,1,a,1,a,0,0,1};
        const auto key=index(call(w2c_frames_keyPtr),20);
        std::copy_n(keys,20,mem+key);
        call([](auto* p){w2c_frames_keys(p,4);return 0u;});
        prepared();
    }
    void reset() noexcept {Voice::reset();ms=0.;phase.fill(0.);}
    void render(double bpm) noexcept {process(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {process<true>(bpm,52.,nullptr);return volts[47];}
    void listen(double bpm,double note,float* out) noexcept {process(bpm,note,out);}
    template<bool finalOnly=false>
    void process(double bpm,double note,float* out) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,16>{1,1,1,1,0,0,0,0,.84f,.5f,0,.43f,0,1,0,1});
        const auto position=v[0]+v[1]*.5*std::sin(6.283185307179586*(bpm/112.*ms*(.00008+.001*v[2])));
        ++ms;
        const auto q=block(bpm,std::clamp(position,0.,1.),note,out?336:48);
        if(!good()){volts.fill(0.);return;}
        if(!out){
            for(unsigned i=finalOnly?47u:0u;i<48;i++)volts[i]=5.*mem[q+i];
            return;
        }
        double step[4];
        const auto f=hz(note);
        for(unsigned h=0;h<4;h++)step[h]=f*octaveRatio(h*v[3])/48000.;
        for(unsigned i=0;i<48;i++){
            double l=0.,r=0.;
            for(unsigned h=0;h<4;h++){
                const auto mix=mem[q+96*h+i]*(1.-v[4])+mem[q+96*((h+1)%4)+i]*v[4];
                phase[h]=sources::wrap(phase[h]+step[h]);
                const double sample=sources::sine(phase[h])*mix*.28,pan=(h/3.-.5)*.72;
                l+=sample*(.5-pan);r+=sample*(.5+pan);
            }
            monitor(out,i,l,r);
        }
    }
};
struct StreamVoice final : RACK_PANEL(streams) {
    double a=0.,b=0.,dc=0.,age=0.;
    std::uint32_t seed=321;
    StreamVoice():Voice({.3,.72,.12,.3,.18}){index(in*4,192);prepared();}
    void reset() noexcept {Voice::reset();a=b=age=dc=0.;seed=321;}
    void render(double bpm) noexcept {process(bpm,52.,nullptr);}
    void listen(double bpm,double note,float* out) noexcept {process(bpm,note,out);}
    double pitch(double bpm) noexcept {process<true>(bpm,52.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void process(double bpm,double note,float* out) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,16>{0,0,1,0,0,0,0,3,0,0,1,0,0,0,0,1});
        if(clock.beat>=1.)age=0.;
        const double env=.17+.83*std::exp(-age/100.),decay=std::exp(-age/15.);
        const double f=hz(note);
        auto sine=[](double p){return std::sin(6.283185307179586*p);};
        float dry[48],right[48];
        for(unsigned i=0;i<48;i++){
            a+=f/48000.;b+=f*1.501/48000.;
            if(a>=1.)a-=1.;
            if(b>=1.)b-=1.;
            seed=1664525u*seed+1013904223u;
            const double x=sine(a),y=sine(b),noise=(seed/2147483648.-1.)*decay;
            dry[i]=mem[in+i]=float(std::clamp((.44*x+.22*y+.14*sine(5*a))*env+noise*.24,-1.,1.));
            right[i]=mem[in+96+i]=float(std::clamp((.48*y+.26*x)*env+noise*.29,-1.,1.));
        }
        ++age;
        const auto q=block(bpm,v[0],note,out?144:48);
        if(!good()){volts.fill(0.);return;}
        for(unsigned i=0;i<48;i++){
            const double left=mem[q+i]*(1.-v[4])+dry[i]*v[4];
            if(out)monitor(out,i,left,mem[q+96+i]*(1.-v[4])+right[i]*v[4]);
            else if(finalOnly&&i!=47)dc+=.0013*(left-dc);
            else volts[i]=lead::tap(left,dc);
        }
    }
};
struct TideVoice final : RACK_PANEL(tides) {
    unsigned jacks=0;
    std::uint64_t sample=0,period=0,rise=0;
    bool high=false,triggered=false;
    // Reset the sample counter, not half a megabyte of delay memory on
    // the host thread. No older sample is read until it has been replaced.
    std::array<float,131072> delay{};
    void reset() noexcept {Voice::reset();sample=period=rise=0;high=triggered=false;}
    TideVoice():Voice({.42,.65,.49,.25,.29}){
        index(controlPtr*4,21);jacks=index(call(w2c_tides_tidesJacks),192);prepared();
    }
    double pitch(double bpm) noexcept {render<true>(bpm);return volts[47];}
    template<bool finalOnly=false>
    void render(double bpm) noexcept {
        controls(std::array<float,21>{0,0,0,2,0,1,0,3,2,0,1,0,0,0,0,0,0,float(bpm),0,0,0});
        block(bpm,v[0]);
        if(!good()){volts.fill(0.);return;}
        if constexpr(finalOnly)volts[47]=mem[jacks+47];
        else std::copy_n(mem+jacks,48,volts.data());
    }
    void listen(double bpm,double note,float* out) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,21>{0,0,0,2,0,1,0,3,2,0,1,0,0,0,0,0,0,float(bpm),0,0,0});
        block(bpm,v[0],note);
        if(!good())return;
        const double fallback=48000./(hz(note)*2.);
        for(unsigned i=0;i<48;i++,sample++){
            const bool pulse=mem[jacks+48+i]!=0.f;
            if(pulse&&!high){
                if(triggered)period=sample-rise;
                rise=sample;triggered=true;
            }
            high=pulse;
            const double l=mem[jacks+144+i]*.2;
            delay[sample&131071]=float(mem[jacks+96+i]*.125);
            const double len=v[4]*std::min(131070.,.5*(period?double(period):fallback));
            const auto n=unsigned(len);
            const double t=len-n;
            auto read=[this](unsigned k){return sample>=k?delay[(sample-k)&131071]:0.f;};
            const double y=read(n)*(1.-t)+read(n+1)*t;
            monitor(out,i,float((1.-v[3])*l+v[3]*y),float((1.-v[3])*y+v[3]*l));
        }
    }
};
struct SlopeVoice final : RACK_PANEL(tides2) {
    double ms=0.;
    void reset() noexcept {Voice::reset();ms=0.;}
    SlopeVoice():Voice({.4,.68,.31,.5,.2}){index(controlPtr*4,17);prepared();}
    double pitch(double bpm) noexcept {render<true>(bpm);return volts[47];}
    template<bool finalOnly=false>
    void render(double bpm) noexcept {
        controls(std::array<float,17>{0,.5f,0,.51f});
        const auto q=block(bpm,v[0]);
        if(!good()){volts.fill(0.);return;}
        if constexpr(finalOnly)volts[47]=mem[q+47];
        else std::copy_n(mem+q,48,volts.data());
    }
    void listen(double bpm,double note,float* out) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,17>{0,.5f,0,.51f});
        const auto q=block(bpm,v[0],note,336);
        if(!good())return;
        const double turn=bpm/112.*ms*v[4]*.0008;
        ++ms;
        double pan[4];
        for(unsigned h=0;h<4;h++)pan[h]=.5+.5*sources::sine(h/4.+turn);
        for(unsigned i=0;i<48;i++){
            double l=0.,r=0.;
            for(unsigned h=0;h<4;h++){
                const double signal=mem[q+96*h+i]*.15,gain=(h%2?v[2]:1.-v[2])*.8;
                l+=signal*gain*(1.-v[3]*pan[h]);r+=signal*gain*(1.-v[3]+v[3]*pan[h]);
            }
            monitor(out,i,l,r);
        }
    }
};
struct MultiVoice final : RACK_PANEL(yarns) {
    double frame=0.,phase=1.,end=0.,tempo=0.;
    bool held=false;
    unsigned cv=0,key=0;
    struct Message {unsigned char status,a,b,offset;};
    std::array<Message,1024> pending{};
    unsigned queued=0;
    bool host=false,plug=false,attached=false,reinit=false;
    void resetInput() noexcept {queued=0;host=plug=attached=reinit=false;}
    void push(int status,int a,int b,unsigned offset=0) noexcept {
        // Rack jacks attach on the first sounding interval. Until then
        // the receiver uses the smaller pre-connection queue.
        if(queued>=(attached?pending.size():512u)){
            queued=0;reinit=true;return;
        }
        pending[queued++]={static_cast<unsigned char>(status),static_cast<unsigned char>(a),
                           static_cast<unsigned char>(b),static_cast<unsigned char>(offset)};
    }
    void input(int kind,int ch,int a,int b,bool pedal) noexcept {
        if(kind<128||kind>=240)return;
        if(kind==144&&b)host=true;
        // An internal release can occupy the last firmware slot.
        // At capacity keep the final simultaneous bend and CC1 per
        // channel. Every other event is an ordering boundary.
        if(queued>=(attached?1015u:512u)){
            unsigned seen=0,write=queued;
            for(unsigned i=queued;i;){
                const auto m=pending[--i];
                const unsigned type=m.status&240;
                if(m.offset||!(type==224||(type==176&&m.a==1)))seen=0;
                else{
                    const auto bit=1u<<((m.status&15)+(type==224?16:0));
                    if(seen&bit)continue;
                    seen|=bit;
                }
                pending[--write]=m;
            }
            if(write){
                queued-=write;
                for(unsigned i=0;i<queued;++i)pending[i]=pending[i+write];
            }
        }
        if(kind==176&&a==121&&pedal)push(kind+ch,64,0);
        push(kind+ch,a,b);
    }
    void clearHost() noexcept {
        if(!host)return;
        for(int ch=0;ch<16;++ch){push(176+ch,64,0);push(176+ch,123,0);}
        host=false;
    }
    MultiVoice():Voice({.333,.583,.167,.6,.9}){
        index(controlPtr*4,28);
        cv=index(call(w2c_yarns_yarnsState),48*30)+22*48;
        prepared();
    }
    void reset() noexcept {Voice::reset();resetInput();frame=end=tempo=0.;phase=1.;held=false;key=0;}
    void render(double bpm) noexcept {process(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {process<true>(bpm,52.,nullptr);return volts[47];}
    void listen(double bpm,double note,float* out) noexcept {process(bpm,note,out);}
    template<bool finalOnly=false>
    void process(double bpm,double note,float* out) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        controls(std::array<float,28>{1,0,0,0,0,0,0,32,1,0,0,2,0,0,0,float(v[4])});
        attached=true;
        if(plug!=host){
            if(held)push(128,key,0);
            held=false;plug=host;phase=1.;
        }
        const double speed=bpm/2880000.;
        // With the internal clock disconnected, no internal event can
        // fire. Advance the exact integer sample count and keep the
        // regular per-sample loop for a pending release or a large clock.
        if(plug&&!held&&frame<=0x1p53-48.)frame+=48.;
        else for(unsigned i=0;i<48;i++){
            const bool clock=!plug&&phase>=1.-1e-10;
            if(held&&(clock||frame>=end)){push(128,key,0,i);held=false;}
            if(clock){
                key=unsigned(std::round(note));
                push(144,key,100,i);held=true;
                phase=std::max(0.,phase-1.);end=frame+std::round(.45/speed);
            }
            if(!plug)phase+=speed;
            ++frame;
        }
        const auto buffer=call([this,bpm](auto* p){
            if(!tempo||reinit){
                reinit=false;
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
            // Match the receiver's per-block limit including internal
            // gates. A panic clears pending events before dispatch.
            if(queued>1016)w2c_yarns_yarnsPanic(p);
            else for(unsigned j=0;j<queued;++j){
                const auto& m=pending[j];
                w2c_yarns_yarnsRackEvent(p,m.offset,m.status,m.a,m.b);
            }
            queued=0;
            return w2c_yarns_yarnsRun(p,0);
        });
        if(!good()){volts.fill(0.);return;}
        if(!out){
            if constexpr(finalOnly)volts[47]=mem[cv+47];
            else std::copy_n(mem+cv,48,volts.data());
            return;
        }
        const auto q=output(buffer,336);
        if(!good())return;
        for(unsigned i=0;i<48;i++){
            double l=0.,r=0.;
            for(unsigned h=0;h<4;h++){
                const double signal=mem[q+96*h+i]*.24,pan=.5+v[3]*(h/3.-.5);
                l+=signal*(1.-pan);r+=signal*pan;
            }
            monitor(out,i,l,r);
        }
    }
};
#undef RACK_PANEL
}
