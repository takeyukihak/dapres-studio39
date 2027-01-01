// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "../Kernels.h"
#include "gen/plaits.h"
#include "gen/braids.h"
#include <algorithm>
#include <array>
#include <cmath>

namespace rack::direct {
namespace lead {
// The unpatched source triggers when the previous control interval has
// reached the beat. Keep its phase across host stops and tempo edits.
struct Clock {
    double beat=1.;
    bool step(double bpm) noexcept {
        const bool hit=beat>=1.;
        if(hit)beat=0.;
        beat+=1./(60000./bpm);
        return hit;
    }
};
// Port zero follows the left monitor. The panel rounds to float before
// the rack scales the value to volts in double precision.
inline float monitor(double signal,double& dc) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    dc+=.0013*(signal-dc);
    const double x=signal-dc;
    return x==0?float(x):float(.58*std::tanh(.66*x));
}
inline double tap(double signal,double& dc) noexcept {
    return 5.*monitor(signal,dc);
}
}
struct LeadA final : Kernel<w2c_plaits,wasm2c_plaits_instantiate,wasm2c_plaits_free> {
    lead::Clock clock;
    double dc=0.,rightDC=0.;
    std::array<double,5> v{.34,.46,.38,.65,.45};
    std::array<double,48> volts{};
    LeadA(){
        call([](auto* p){w2c_plaits_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_plaits_controls),28);
        call(w2c_plaits_init);
        prepared();
    }
    void reset() noexcept {
        Kernel::reset();clock={};dc=rightDC=0.;volts.fill(0.);
    }
    void render(double bpm,float note=52.f,float* stereo=nullptr) noexcept {
        process<false>(bpm,note,stereo);
    }
    // A modulation bus observes the last voltage of this interval.
    // The DC filter and oscillator still run at their full rates.
    double pitch(double bpm) noexcept {process<true>(bpm,52.f,nullptr);return volts[47];}
private:
    template<bool pitchOnly>
    void process(double bpm,float note,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        constexpr std::array<float,28> panel={
            .6f,0,1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,.5f,.5f,1,.5f};
        std::copy(panel.begin(),panel.end(),mem+controlPtr);
        const bool hit=clock.step(bpm),gate=clock.beat<.45;
        const auto q=output(call([this,gate,hit,note](auto* p){
            w2c_plaits_plaitsPatch(p,0);
            return w2c_plaits_run(p,note,float(v[0]),float(v[1]),float(v[2]),float(v[3]),12,gate,hit);
        }),144);
        if(!good()){volts.fill(0.);return;}
        for(int i=0;i<48;++i){
            const double l=mem[q+i],r=mem[q+96+i];
            const double mid=(l+r)*.5,side=(l-r)*v[4];
            if constexpr(pitchOnly){
                if(i<47){dc+=.0013*(mid+side-dc);continue;}
            }
            const auto left=lead::monitor(mid+side,dc);
            volts[i]=5.*left;
            if(stereo){
                stereo[2*i]=left;
                stereo[2*i+1]=lead::monitor(mid-side,rightDC);
            }
        }
    }
};
struct LeadB final : Kernel<w2c_braids,wasm2c_braids_instantiate,wasm2c_braids_free> {
    lead::Clock clock;
    double phase=0.,dc=0.;
    bool even=true;
    float* pins=nullptr;
    std::array<double,5> v{.43,.51,.55,.24,.25};
    std::array<double,48> volts{};
    LeadB(){
        call([](auto* p){w2c_braids_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_braids_controls),31);
        call(w2c_braids_init);
        pins=view<float>(call(w2c_braids_braidsInputs),288);
        prepared();
    }
    void reset() noexcept {
        Kernel::reset();clock={};phase=dc=0.;even=true;volts.fill(0.);
    }
    void render(double bpm,float note=52.f,float* stereo=nullptr) noexcept {
        process<false>(bpm,note,stereo);
    }
    // A modulation bus observes the last voltage of this interval.
    // The DC filter and oscillator still run at their full rates.
    double pitch(double bpm) noexcept {process<true>(bpm,52.f,nullptr);return volts[47];}
private:
    template<bool pitchOnly>
    void process(double bpm,float note,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        // Trigger and timbre modulation are normalled. The extra offset
        // follows alternating rising edges, including the initial strike.
        constexpr std::array<float,31> panel={
            0,6,6,0,1,0,5,0,0,0,0,0,2,0,0,0,0,0,0,0,.5f,0,0,4,0,0,0,0,0,0,5};
        std::copy(panel.begin(),panel.end(),mem+controlPtr);
        const bool hit=clock.step(bpm),gate=clock.beat<.45;
        if(hit)even=!even;
        const double delta=(.1+7.*v[3])/48000.;
        const float offset=even?float(v[4]*(1.-2.*v[0])):0.f;
        for(int i=0;i<48;++i){
            pins[i]=hit&&!i?5.f:0.f;
            pins[48+i]=pins[144+i]=pins[192+i]=0.f;
            pins[96+i]=float(5.*std::sin(6.283185307179586*phase));
            phase+=delta;if(phase>=1.)phase-=1.;
            pins[240+i]=offset;
        }
        const auto q=output(call([this,gate,hit,note](auto* p){
            return w2c_braids_run(p,note,float(v[0]),float(v[1]),float(v[2]),float(v[3]),14,gate,hit);
        }),96);
        if(!good()){volts.fill(0.);return;}
        for(int i=0;i<48;++i){
            const double a=mem[q+2*i],b=mem[q+2*i+1];
            if constexpr(pitchOnly){
                if(i<47){dc+=.0013*((a+b)*.5-dc);continue;}
            }
            const auto sample=lead::monitor((a+b)*.5,dc);
            volts[i]=5.*sample;
            if(stereo)stereo[2*i]=stereo[2*i+1]=sample;
        }
    }
};
}
