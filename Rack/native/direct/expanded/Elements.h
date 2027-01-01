// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Pair.h"
#include "gen/elements.h"
#include <algorithm>
#include <array>
#include <cmath>

namespace rack::direct {
// Elements, modal panel with no incoming cables. Two 16-frame scans
// produce one millisecond of sound at 32 kHz. Port 0 is Monitor.
struct BodyVoice final : private Kernel<w2c_elements,wasm2c_elements_instantiate,wasm2c_elements_free> {
private:
    static constexpr std::array<float,64> panel{
        0,.37f,.28f,.45f,.4f,1,0,.86f,.7f,.75f,.9f,.48f,.48f,.48f,
        0,0,0,0,0,0,0,0,0,0,0,0,1,.5f,1
    };
    float *input=nullptr,*pins=nullptr;
    std::uint16_t* trim=nullptr;
    double phase=0,beat=0,dc=0,dcR=0;
    bool first=true,odd=false,finite=true;

    void scan(bool gate) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        // The normalled FM and timbre inputs share a 1 Hz oscillator.
        // Pressure is generated from the unrounded panel setting.
        constexpr double rate=1./48000.;
        std::fill_n(input,192,0.f);
        trim[14]=trim[15]=0;
        for(unsigned row=0;row<2;++row){
            auto* const p=pins+row*18;
            const float cv=float(5.*std::sin(6.283185307179586*(phase+row*24.*rate)));
            p[0]=0;p[1]=cv;p[2]=gate?5.f:0.f;p[3]=float(10.*.86-5.);
            p[4]=p[5]=0;
            std::fill_n(p+6,10,cv);
            p[16]=float(0xffffu&~((1u<<4)|(1u<<5)));p[17]=0;
        }
        phase+=48.*rate;
        if(phase>=1.)phase-=1.;
    }
public:
    std::array<double,5> v{.33,.48,.71,.55,.27};
    std::array<double,48> volts{};
    BodyVoice(){
        call([](auto* p){w2c_elements_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_elements_controls),64);
        input=view<float>(call(w2c_elements_init),192);
        pins=view<float>(call(w2c_elements_elementsPins),36);
        trim=view<std::uint16_t>(call(w2c_elements_elementsTrim),16);
        prepared();
    }
    void reset() noexcept {
        Kernel::reset();
        phase=beat=dc=dcR=0;
        first=finite=true;odd=false;
        volts.fill(0.);
    }
    bool good() const noexcept {return Kernel::good()&&finite;}
    void listen(double bpm,double note,float* stereo) noexcept {render(bpm,note,stereo);}
    double pitch(double bpm) noexcept {render<true>(bpm);return volts[47];}
    template<bool finalOnly=false>
    void render(double bpm,double note=52.,float* stereo=nullptr) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        if(!good()){volts.fill(0.);return;}
        if(!(bpm>0.)||!std::isfinite(bpm))bpm=112.;
        const bool hit=first||beat>=1.;
        if(hit){
            if(!first)odd=!odd;
            first=false;beat=0.;
        }
        beat+=1./(60000./bpm);
        const bool gate=beat<.45;
        const float geometry=float(std::clamp(v[0]+(odd?1.:-1.)*.4*v[4],0.,1.));
        std::copy(panel.begin(),panel.end(),mem+controlPtr);
        scan(gate);
        const auto offset=output(call([this,geometry,gate,hit,note](auto* p){
            return w2c_elements_run(p,float(note),geometry,float(v[1]),float(v[2]),float(v[3]),0,gate,hit);
        }),128);
        if(!good()){volts.fill(0.);return;}
        const auto* const signal=mem+offset;
        for(unsigned i=0;i<48;++i){
            // Interpolate in double precision before the monitor filter.
            const unsigned j=i*2/3;
            double x=signal[j];
            if(j<31)x+=(signal[j+1]-x)*(i*2./3.-j);
            dc+=.0013*(x-dc);
            const double y=x-dc;
            if(!std::isfinite(y)){finite=false;volts.fill(0.);return;}
            if constexpr(finalOnly)if(i!=47)continue;
            const float monitor=y==0.?float(y):float(.58*std::tanh(.66*y));
            volts[i]=5.*monitor;
            if(stereo){
                double r=signal[96+j];
                if(j<31)r+=(signal[97+j]-r)*(i*2./3.-j);
                stereo[2*i]=monitor;
                stereo[2*i+1]=lead::monitor(r,dcR);
            }
        }
    }
};
}
