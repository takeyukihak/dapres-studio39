// SPDX-License-Identifier: AGPL-3.0-only
// Local input in Grains.h and audition in Sources.h are GPL-3.0-or-later.
#pragma once
#include "Grains.h"
#include "Analog.h"
#include "Pair.h"
#include "gen/warps.h"
#include "gen/peaks.h"
#include "gen/grids.h"
#include "gen/branches.h"
#include "gen/edges.h"

namespace rack::direct {
struct WarpVoice final : Kernel<w2c_warps,wasm2c_warps_instantiate,wasm2c_warps_free>, LocalInput {
    unsigned inputPtr=0;
    inline static constexpr std::array<double,5> stock{.47,.62,.72,.53,.25};
    std::array<double,5> v=stock;
    WarpVoice(){
        call([](auto* p){w2c_warps_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_warps_controls),24);
        inputPtr=index(call(w2c_warps_init),192);
        prepared();
    }
    void reset() noexcept {Kernel::reset();static_cast<LocalInput&>(*this)={};v=stock;}
    void render(double bpm) noexcept {listen(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {listen<true>(bpm,52.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void listen(double bpm,double note,float* monitorOut) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        float* in=mem+inputPtr;
        excite<96>(in,bpm,note);
        constexpr float panel[24]={0,0,0,0,0,0,0,1,2,0,0,0,0,0,1,0,48,1,49};
        std::copy_n(panel,24,mem+controlPtr);
        const double angle=v[4]*1.5707963267948966;
        const double co=std::cos(angle),si=std::sin(angle);
        for(int k=0;k<96;k++){
            const double a=5.*in[k],b=5.*in[96+k];
            in[k]=float((a*co+b*si)/8.);
            in[96+k]=float((b*co-a*si)/8.);
        }
        const auto q=output(call([this,note](auto* p){
            return w2c_warps_run(p,float(note),v[0],v[1],v[2],v[3],0,beat<.45,hit);
        }),192);
        if(!good()){volts.fill(0);return;}
        for(int i=0;i<48;i++){
            const auto left=(double(mem[q+2*i])+mem[q+2*i+1])*.5;
            if(monitorOut)stereo(monitorOut,i,left,(double(mem[q+96+2*i])+mem[q+97+2*i])*.5);
            else monitor<finalOnly>(i,left);
        }
    }
};

struct TriggerVoice {
    struct Tick {double beat=0.;uint64_t ms=0,age=0,at=0;bool gate=false,hit=false,second=false;};
    Tick time{};
    double leftDC=0.,rightDC=0.;
    void sample(float* stereo,int i,double left,double right) noexcept {
        stereo[i*2]=lead::monitor(left,leftDC);
        stereo[i*2+1]=lead::monitor(right,rightDC);
    }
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
// The two control modules have different trigger sources. Their
// unpatched monitors share the same three oscillator lanes. Preserve
// float decay and double phase across successive 48-frame intervals.
struct DrumMonitor : TriggerVoice {
    std::array<double,3> phase{};
    std::array<float,3> drum{};
    template<bool grid> void monitor(const float* state,double note,double c,double d,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        const double f=440.*octaveRatio((note-69.)/12.);
        for(int i=0;i<48;i++){
            if constexpr(grid){
                const int mask=int(state[i]),flags=int(state[48+i]);
                if(flags&8)for(int h=0;h<3;h++)
                    if(mask&(1<<h))drum[h]=(mask&(8<<h))?1.f:.72f;
            }else{
                for(int h=0;h<2;h++)if(state[i+96*h+240])drum[h]=1.f;
            }
            double l=0.,r=0.;
            for(int h=0;h<3;h++){
                const double e=drum[h];
                const double hz=grid?(h==0?52.+83.*e:h==1?183.:3770.)*f/164.814:f*(h?2.+d*2.:1.+c);
                phase[h]=sources::wrap(phase[h]+std::min(hz,18000.)/48000.);
                const double y=sources::sine(phase[h])*e*.43;
                l+=y*(1.-h*.32);r+=y*(.36+h*.32);
                drum[h]=float(e*(h==2&&grid?.996:.99953));
            }
            sample(stereo,i,l,r);
        }
    }
};
struct PeakVoice final : Kernel<w2c_peaks,wasm2c_peaks_instantiate,wasm2c_peaks_free>, TriggerVoice {
    unsigned trace=0;
    static constexpr std::array<double,5> initialV{.42,.52,.58,.62,.32};
    std::array<double,5> v=initialV;
    PeakVoice(){
        call([](auto* p){w2c_peaks_0x5Finitialize(p);return 0u;});
        call(w2c_peaks_init);
        trace=index(call(w2c_peaks_peaksTrace),768);
        prepared();
    }
    void reset() noexcept {Kernel::reset();v=initialV;static_cast<TriggerVoice&>(*this)={};}
    void render(double bpm) noexcept {listen(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {listen<true>(bpm,52.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void listen(double bpm,double note,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        step(bpm,1.,v[4]);
        const auto q=output(call([this,note](auto* p){
            w2c_peaks_peaksIO(p,2,0,0,0);
            w2c_peaks_peaksZero(p,0,0,0,0,0);
            for(unsigned k=0;k<2;k++)w2c_peaks_peaksConfig(p,k,~0u,0,0,0,0,0,1,1,0,1,0);
            const double offset=(note-52.)/72.;
            return w2c_peaks_run(p,float(note),std::clamp(v[0]+offset,0.,1.),v[1],
                                 std::clamp(v[2]+offset,0.,1.),v[3],0,time.second,time.hit);
        }),144);
        if(!good()){volts.fill(0);if(stereo)std::fill_n(stereo,96,0.f);return;}
        for(unsigned i=finalOnly?47u:0u;i<48;i++)volts[i]=mem[trace+16*i+5];
        if(stereo)for(int i=0;i<48;i++){
            const double l=mem[q+i],r=mem[q+i+96];
            sample(stereo,i,l+.22*r,r+.22*l);
        }
    }
};
struct GridVoice final : Kernel<w2c_grids,wasm2c_grids_instantiate,wasm2c_grids_free>, DrumMonitor {
    static constexpr std::array<double,5> initialV{.38,.55,.68,.21,.25};
    std::array<double,5> v=initialV;
    unsigned grid=0;
    GridVoice(){
        call([](auto* p){w2c_grids_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_grids_controls),16);
        call(w2c_grids_init);
        grid=index(call(w2c_grids_gridState),48*24);
        prepared();
    }
    void reset() noexcept {Kernel::reset();v=initialV;static_cast<DrumMonitor&>(*this)={};}
    void render(double bpm) noexcept {listen(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {listen<true>(bpm,52.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void listen(double bpm,double note,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        step(bpm,8.,v[4],false);
        constexpr float panel[16]={0,.68f,.54f,.81f,0,16,12,7,0,0,0,1};
        std::copy_n(panel,16,mem+controlPtr);
        const auto q=output(call([this,bpm,note](auto* p){
            w2c_grids_gridPatch(p,0);
            w2c_grids_gridHost(p,unsigned(bpm),0,v[4]);
            return w2c_grids_run(p,float(note),v[0],v[1],v[2],v[3],0,time.gate,time.hit);
        }),48);
        if(!good()){volts.fill(0);if(stereo)std::fill_n(stereo,96,0.f);return;}
        for(unsigned i=finalOnly?47u:0u;i<48;i++)volts[i]=5.*mem[q+i];
        if(stereo)monitor<true>(mem+grid,note,v[2],v[3],stereo);
    }
};
struct BranchVoice final : Kernel<w2c_branches,wasm2c_branches_instantiate,wasm2c_branches_free>, DrumMonitor {
    static constexpr std::array<double,5> initialV{.54,.47,.48,.67,.39};
    std::array<double,5> v=initialV;
    BranchVoice(){
        call([](auto* p){w2c_branches_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_branches_controls),16);
        call(w2c_branches_init);
        prepared();
    }
    void reset() noexcept {Kernel::reset();v=initialV;static_cast<DrumMonitor&>(*this)={};}
    void render(double bpm) noexcept {listen(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {listen<true>(bpm,52.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void listen(double bpm,double note,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        step(bpm,2.,v[4]);
        constexpr float panel[16]={0,0,0,0,0,1};
        std::copy_n(panel,16,mem+controlPtr);
        mem[controlPtr+11]=float(v[4]);
        const auto q=output(call([this,note](auto* p){
            w2c_branches_branchesPatch(p,16);
            return w2c_branches_run(p,float(note),v[0],v[1],v[2],v[3],0,time.gate,time.hit);
        }),384);
        if(!good()){volts.fill(0);if(stereo)std::fill_n(stereo,96,0.f);return;}
        for(unsigned i=finalOnly?47u:0u;i<48;i++)volts[i]=5.*mem[q+i];
        if(stereo)monitor<false>(mem+q,note,v[2],v[3],stereo);
    }
};
struct EdgeVoice final : Kernel<w2c_edges,wasm2c_edges_instantiate,wasm2c_edges_free>, TriggerVoice {
    static constexpr std::array<double,5> initialV{.6,.35,.25,.75,.33};
    std::array<double,5> v=initialV;
    double dc=0.;
    EdgeVoice(){
        call([](auto* p){w2c_edges_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_edges_controls),55);
        call(w2c_edges_init);
        prepared();
    }
    void reset() noexcept {Kernel::reset();v=initialV;static_cast<TriggerVoice&>(*this)={};dc=0.;}
    void render(double bpm) noexcept {listen(bpm,52.,nullptr);}
    double pitch(double bpm) noexcept {listen<true>(bpm,52.,nullptr);return volts[47];}
    template<bool finalOnly=false>
    void listen(double bpm,double note,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        step(bpm,1.,v[4]);
        constexpr float panel[55]={0,0,.5f,0,7,1,.5f,0,-12,2,.5f,0,0,0,.5f,12,0,0,0,0,3,4,12,0,0,0,0,0,0,3,4,7,0,0,0,0,0,0,4,4,7,12,0,0,0,0,0,5,4,7,12,24,0,0,0};
        std::copy_n(panel,55,mem+controlPtr);
        const auto q=output(call([this,note](auto* p){
            w2c_edges_edgesPatch(p,0);
            w2c_edges_gatePatch(p,0,0);
            w2c_edges_edgesClock(p,0);
            return w2c_edges_run(p,float(note),v[0],v[1],v[2],v[3],0,time.gate,time.hit);
        }),336);
        if(!good()){volts.fill(0);if(stereo)std::fill_n(stereo,96,0.f);return;}
        const double scale=std::pow(2.,12.-10.*v[4]);
        for(unsigned i=0;i<48;i++){
            const double sum=double(mem[q+i])+mem[q+i+96]+mem[q+i+192]+mem[q+i+288];
            const double x=sum*.25*scale,base=std::floor(x);
            if(stereo){
                const double rounded=std::copysign(x-base<.5?base:base+1.,x);
                stereo[2*i]=stereo[2*i+1]=lead::monitor(rounded/scale,dc);
            }else{
                const double signal=std::floor(x+.5)/scale;
                if(finalOnly&&i!=47)dc+=.0013*(signal-dc);
                else volts[i]=lead::tap(signal,dc);
            }
        }
    }
};
}
