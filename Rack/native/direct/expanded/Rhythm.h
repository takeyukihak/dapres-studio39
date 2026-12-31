// SPDX-License-Identifier: AGPL-3.0-only
// Local input processing in Grains.h is GPL-3.0-or-later.
#pragma once
#include "Grains.h"
#include "Pair.h"
#include "gen/warps.h"
#include "gen/peaks.h"
#include "gen/grids.h"
#include "gen/branches.h"
#include "gen/edges.h"

namespace rack::direct {
struct WarpVoice final : Kernel<w2c_warps,wasm2c_warps_instantiate,wasm2c_warps_free>, LocalInput {
    unsigned inputPtr=0;
    std::array<double,5> v{.47,.62,.72,.53,.25};
    WarpVoice(){
        call([](auto* p){w2c_warps_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_warps_controls),24);
        inputPtr=index(call(w2c_warps_init),192);
        prepared();
    }
    void reset() noexcept {Kernel::reset();static_cast<LocalInput&>(*this)={};}
    void render(double bpm) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        float* in=mem+inputPtr;
        excite<96>(in,bpm,52.);
        constexpr float panel[24]={0,0,0,0,0,0,0,1,2,0,0,0,0,0,1,0,48,1,49};
        std::copy_n(panel,24,mem+controlPtr);
        const double angle=v[4]*1.5707963267948966;
        const double co=std::cos(angle),si=std::sin(angle);
        for(int k=0;k<96;k++){
            const double a=5.*in[k],b=5.*in[96+k];
            in[k]=float((a*co+b*si)/8.);
            in[96+k]=float((b*co-a*si)/8.);
        }
        const auto q=output(call([this](auto* p){
            return w2c_warps_run(p,52.f,v[0],v[1],v[2],v[3],0,beat<.45,hit);
        }),192);
        if(!good()){volts.fill(0);return;}
        for(int i=0;i<48;i++)monitor(i,(double(mem[q+2*i])+mem[q+2*i+1])*.5);
    }
};
struct TriggerVoice {
    struct Tick {double beat=0.;uint64_t ms=0,age=0,at=0;bool gate=false,hit=false,second=false;};
    Tick time{};
    std::array<double,48> volts{};
    void step(double bpm,double divisor,double x,bool periodic=true) noexcept {
        const double period=60000./bpm/divisor;
        time.hit=!time.ms||(periodic&&time.beat>=1.);
        if(time.hit){
            time.beat=0.;time.age=0;
            time.at=uint64_t(std::round(x*(period-1.)));
        }
        time.beat+=1./period;
        time.gate=time.beat<.45;
        time.second=time.age==time.at;
        ++time.age;++time.ms;
    }
};
struct PeakVoice final : Kernel<w2c_peaks,wasm2c_peaks_instantiate,wasm2c_peaks_free>, TriggerVoice {
    unsigned trace=0;
    std::array<double,5> v{.42,.52,.58,.62,.32};
    PeakVoice(){
        call([](auto* p){w2c_peaks_0x5Finitialize(p);return 0u;});
        call(w2c_peaks_init);
        trace=index(call(w2c_peaks_peaksTrace),768);
        prepared();
    }
    void reset() noexcept {Kernel::reset();static_cast<TriggerVoice&>(*this)={};}
    void render(double bpm) noexcept {
        step(bpm,1.,v[4]);
        call([this](auto* p){
            w2c_peaks_peaksIO(p,2,0,0,0);
            w2c_peaks_peaksZero(p,0,0,0,0,0);
            for(unsigned k=0;k<2;k++)w2c_peaks_peaksConfig(p,k,~0u,0,0,0,0,0,1,1,0,1,0);
            return w2c_peaks_run(p,52.f,v[0],v[1],v[2],v[3],0,time.second,time.hit);
        });
        if(!good()){volts.fill(0);return;}
        for(unsigned i=0;i<48;i++)volts[i]=mem[trace+16*i+5];
    }
};
struct GridVoice final : Kernel<w2c_grids,wasm2c_grids_instantiate,wasm2c_grids_free>, TriggerVoice {
    std::array<double,5> v{.38,.55,.68,.21,.25};
    GridVoice(){
        call([](auto* p){w2c_grids_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_grids_controls),16);
        call(w2c_grids_init);
        prepared();
    }
    void reset() noexcept {Kernel::reset();static_cast<TriggerVoice&>(*this)={};}
    void render(double bpm) noexcept {
        step(bpm,8.,v[4],false);
        constexpr float panel[16]={0,.68f,.54f,.81f,0,16,12,7,0,0,0,1};
        std::copy_n(panel,16,mem+controlPtr);
        const auto q=output(call([this,bpm](auto* p){
            w2c_grids_gridPatch(p,0);
            w2c_grids_gridHost(p,unsigned(bpm),0,v[4]);
            return w2c_grids_run(p,52.f,v[0],v[1],v[2],v[3],0,time.gate,time.hit);
        }),48);
        if(!good()){volts.fill(0);return;}
        for(unsigned i=0;i<48;i++)volts[i]=5.*mem[q+i];
    }
};
struct BranchVoice final : Kernel<w2c_branches,wasm2c_branches_instantiate,wasm2c_branches_free>, TriggerVoice {
    std::array<double,5> v{.54,.47,.48,.67,.39};
    BranchVoice(){
        call([](auto* p){w2c_branches_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_branches_controls),16);
        call(w2c_branches_init);
        prepared();
    }
    void reset() noexcept {Kernel::reset();static_cast<TriggerVoice&>(*this)={};}
    void render(double bpm) noexcept {
        step(bpm,2.,v[4]);
        constexpr float panel[16]={0,0,0,0,0,1};
        std::copy_n(panel,16,mem+controlPtr);
        mem[controlPtr+11]=float(v[4]);
        const auto q=output(call([this](auto* p){
            w2c_branches_branchesPatch(p,16);
            return w2c_branches_run(p,52.f,v[0],v[1],v[2],v[3],0,time.gate,time.hit);
        }),48);
        if(!good()){volts.fill(0);return;}
        for(unsigned i=0;i<48;i++)volts[i]=5.*mem[q+i];
    }
};
struct EdgeVoice final : Kernel<w2c_edges,wasm2c_edges_instantiate,wasm2c_edges_free>, TriggerVoice {
    std::array<double,5> v{.6,.35,.25,.75,.33};
    double dc=0.;
    EdgeVoice(){
        call([](auto* p){w2c_edges_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_edges_controls),55);
        call(w2c_edges_init);
        prepared();
    }
    void reset() noexcept {Kernel::reset();static_cast<TriggerVoice&>(*this)={};dc=0.;}
    void render(double bpm) noexcept {
        step(bpm,1.,v[4]);
        constexpr float panel[55]={0,0,.5f,0,7,1,.5f,0,-12,2,.5f,0,0,0,.5f,12,0,0,0,0,3,4,12,0,0,0,0,0,0,3,4,7,0,0,0,0,0,0,4,4,7,12,0,0,0,0,0,5,4,7,12,24,0,0,0};
        std::copy_n(panel,55,mem+controlPtr);
        const auto q=output(call([this](auto* p){
            w2c_edges_edgesPatch(p,0);
            w2c_edges_gatePatch(p,0,0);
            w2c_edges_edgesClock(p,0);
            return w2c_edges_run(p,52.f,v[0],v[1],v[2],v[3],0,time.gate,time.hit);
        }),336);
        if(!good()){volts.fill(0);return;}
        const double scale=std::pow(2.,12.-10.*v[4]);
        for(unsigned i=0;i<48;i++){
            const double sum=double(mem[q+i])+mem[q+i+96]+mem[q+i+192]+mem[q+i+288];
            volts[i]=lead::tap(std::floor(sum*.25*scale+.5)/scale,dc);
        }
    }
};
}
