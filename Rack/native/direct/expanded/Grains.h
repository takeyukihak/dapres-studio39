// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once
#include "../Kernels.h"
#include "Pair.h"
#include "Analog.h"
#include "gen/beads.h"
#include <algorithm>
#include <array>
#include <cmath>

namespace rack::direct {
struct LocalInput {
    double phase[2]{},beat=0.,dc=0.,rightDC=0.;
    uint32_t seed=321;
    uint64_t age=0,ms=0;
    bool hit=false;
    std::array<double,48> volts{};
    double wave=0.,sw=0.;
    template<unsigned n>
    void excite(float* input,double bpm,double note) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        constexpr double tau=6.283185307179586;
        hit=!ms||beat>=1.;
        if(hit){beat=0.;age=0;}
        beat+=1./(60000./bpm);
        const double cycle=bpm/112.*double(ms)*.00029;
        wave=std::sin(tau*cycle);sw=std::sin(tau*(cycle+.25));
        const double speed=440.*octaveRatio((note-69.)/12.);
        const double steps[]={speed/(n*1000.),speed*1.501/(n*1000.)};
        const double env=.17+.83*std::exp(-double(age)/100.),decay=std::exp(-double(age)/15.);
        for(unsigned i=0;i<n;i++){
            for(int k=0;k<2;k++){
                phase[k]+=steps[k];
                if(phase[k]>=1.)phase[k]=std::fmod(phase[k],1.);
            }
            seed=1664525u*seed+1013904223u;
            const double v=std::sin(tau*phase[0]),u=std::sin(tau*phase[1]),noise=(seed/2147483648.-1)*decay;
            input[i]=float(std::clamp((.44*v+.22*u+.14*std::sin(tau*(5*phase[0])))*env+noise*.24,-1.,1.));
            input[96+i]=float(std::clamp((.48*u+.26*v)*env+noise*.29,-1.,1.));
        }
        ++ms;++age;
    }
    void stereo(float* output,int i,double left,double right) noexcept {
        output[2*i]=lead::monitor(left,dc);
        output[2*i+1]=lead::monitor(right,rightDC);
    }
    // Pitch takes just the final voltage. Track the DC filter on every
    // sample, including the samples whose nonlinear tap is not observed.
    template<bool finalOnly>
    void monitor(int i,double x) noexcept {
        dc+=.0013*(x-dc);
        if constexpr(finalOnly)if(i!=47)return;
        const double y=x-dc;
        volts[i]=5.*float(y==0.?y:.58*std::tanh(.66*y));
    }
};
struct GrainVoice final: LocalInput {
    Clouds kernel;
    std::array<double,5> v{.17,.45,.74,.68,.18};
    bool good() const noexcept {return kernel.good();}
    void reset() noexcept {static_cast<LocalInput&>(*this)={};kernel.reset();}
    void render(double bpm) noexcept {listen(bpm,60.,nullptr);}
    double pitch(double bpm) noexcept {listen<true>(bpm,60.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void listen(double bpm,double note,float* output) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        float* in=kernel.mem+kernel.inputPtr;
        excite<32>(in,bpm,note);
        static constexpr float controls[28]={0,1,.8f,0,0,0,.5f};
        std::copy_n(controls,28,kernel.mem+kernel.controlPtr);
        kernel.trim[11]=0;std::fill_n(kernel.pins,11,0.f);
        kernel.pins[1]=hit?5.f:0.f;
        kernel.pins[6]=float(5.*in[0]);kernel.pins[7]=float(5.*in[96]);
        kernel.pins[10]=194.f;
        const double gain=(3.3+50.*std::pow(.5,3.321928094887362))/8.3*.2;
        for(int ch=0;ch<2;ch++)for(int i=0;i<32;i++){
            auto& a=in[96*ch+i];
            a=float(std::clamp(float(5.*a)*gain,-1.,1.));
        }
        const double pos=std::clamp(v[0]+v[4]*.4*wave,0.,1.);
        const auto q=kernel.run(float(note),pos,v[1],v[2],v[3],0,0,hit);
        if(!kernel.good())return;
        const auto* src=kernel.mem+q;
        for(int i=0;i<48;i++){
            const int j=i*2/3;const double a=src[j];
            const double t=j==31?0.:i*2./3-j;
            const auto left=float(a+(src[j+1]-a)*t);
            if(output){
                const double b=src[96+j];
                stereo(output,i,left,float(b+(src[97+j]-b)*t));
            }else monitor<finalOnly>(i,left);
        }
    }
};

struct BeadProcessor final:Kernel<w2c_beads,wasm2c_beads_instantiate,wasm2c_beads_free>{
    unsigned inputPtr=0,portPtr=0;
    BeadProcessor(){
        call([](auto* p){w2c_beads_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_beads_controls),24);
        inputPtr=index(call(w2c_beads_init),192);
        portPtr=index(call(w2c_beads_beadsPorts),480);
        prepared();
    }
    unsigned tick(float note,float a,float b,float c,float d,bool hit) noexcept {
        return output(call([=](auto* p){
            w2c_beads_beadsPatch(p,0);w2c_beads_beadsFocus(p,0);
            return w2c_beads_run(p,note,a,b,c,d,0,0,hit?1:0);
        }),192);
    }
};
struct ScatterVoice final:LocalInput {
    BeadProcessor kernel;
    std::array<double,5> v{.025,.58,.51,.98,.32};
    bool good() const noexcept {return kernel.good();}
    void reset() noexcept {static_cast<LocalInput&>(*this)={};kernel.reset();}
    void render(double bpm) noexcept {listen(bpm,60.,nullptr);}
    double pitch(double bpm) noexcept {listen<true>(bpm,60.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void listen(double bpm,double note,float* output) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        excite<48>(kernel.mem+kernel.inputPtr,bpm,note);
        constexpr float controls[24]={0,0,1,0,0,0,0,0,0,0,0,15,0,0,0,0,1,0,0,255,0,128,0,.5f};
        // The existing voltage source has a 23-value control layout.
        // The stereo panel also carries the input choice before the final control.
        std::copy_n(controls,22,kernel.mem+kernel.controlPtr);
        kernel.mem[kernel.controlPtr+22]=output?controls[22]:controls[23];
        if(output)kernel.mem[kernel.controlPtr+23]=controls[23];
        std::fill_n(kernel.mem+kernel.portPtr,480,0.f);
        const double b=v[1]>=.99?v[1]:std::clamp(v[1]+.29*v[4]*wave,0.,1.);
        const double c=std::clamp(v[2]+.29*v[4]*sw,0.,1.);
        const auto q=kernel.tick(float(note),v[0],b,c,v[3],hit);
        if(!kernel.good())return;
        for(int i=0;i<48;i++){
            if(output)stereo(output,i,kernel.mem[q+i],kernel.mem[q+96+i]);
            else monitor<finalOnly>(i,kernel.mem[q+i]);
        }
    }
};
}
