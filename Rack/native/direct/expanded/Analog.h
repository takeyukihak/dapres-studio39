// SPDX-License-Identifier: AGPL-3.0-only
// Audition oscillator derived from Sources.h, GPL-3.0-or-later.
#pragma once
#include "../../Circuit.h"
#include "../../Meters.h"
#include "../../Sources.h"
#include <new>
namespace rack::direct {
// Preserve the reference engine's reciprocal square root for -1/2.
// A one-bit difference in this interval accumulates in phase.
inline double octaveRatio(double x) noexcept {
    return x==-.5?1./std::sqrt(2.):x==.5?std::sqrt(2.):std::pow(2.,x);
}

// Default circuits, each with one outgoing cable on its first socket.
// The audition source is identical across the nine unpatched inputs.
struct AnalogBank final {
    std::array<std::array<double,48>,10> volts{};
private:
    using Bank=circuits::Bank;
    Bank banks[9]={{6,true},{7,true},{8,true},{0,true},{1,true},{2,true},{4,true},{3,true},{5,true}};
    meters::Bank panel;
    double phase=0.,second=0.,beat=1.;
    unsigned age=0;
    unsigned prepared=0;
    std::uint32_t seed=321;
    bool valid=true;
    const double hz=440.*std::exp2((52.-69.)/12.);
    // Each default input is open, the left or right audition signal,
    // or a beat gate. Panels retain the general circuit processor.
    inline static constexpr Bank::Vec<13> sourcesByLane[]={
        {1},{1},{1},{1,1,2,2},{1,2,1},{1,1,2,2},{1,1,2,0,5},{1,1,2,1,2},{1}
    };
    // None of the fixed inputs reads the auxiliary oscillators or noise.
    // Share their progression only within a block with identical starting
    // state and increments. A lane can have a different history after a
    // mask change. Keep all 48 additions and the original wrap order.
    struct Clocks {
        double startLfo=0.,startOsc=0.,dl=0.,ds=0.;
        double lfo=0.,osc=0.,low=0.,tone=0.;
        std::uint32_t startSeed=0,seed=0;
        bool ready=false;
        void advance(Bank& b) noexcept {
            if(!ready||startLfo!=b.lfo||startOsc!=b.osc||startSeed!=b.random||
               dl!=b.control[4]||ds!=b.control[3]){
                startLfo=lfo=b.lfo;startOsc=osc=b.osc;startSeed=seed=b.random;
                dl=b.control[4];ds=b.control[3];
                for(int i=0;i<48;++i){
                    seed=1664525u*seed+1013904223u;
                    if(i==47){
                        low=5*std::sin(circuits::tau*lfo);
                        tone=5*std::sin(circuits::tau*osc);
                    }
                    lfo+=dl;osc+=ds;
                    if(lfo>=1||lfo<0)lfo=std::fmod(lfo,1.);
                    if(osc>=1||osc<0)osc=std::fmod(osc,1.);
                }
                ready=true;
            }
            b.lfo=lfo;b.osc=osc;b.random=seed;
            b.volts[6]=low;b.volts[8]=tone;
        }
    };
    template<int lane,int model>
    bool pitch() noexcept {
        constexpr auto& inputs=sourcesByLane[lane];
        static_assert([]{
            for(const double k:sourcesByLane[lane])
                if(k!=0&&k!=1&&k!=2&&k!=5)return false;
            return true;
        }(),"Unknown circuit source");
        auto& b=banks[lane];
        const auto& source=banks[0];
        auto feed=[&](int t){
            for(int k=0;k<Bank::inputs[model];++k){
                if(inputs[k]==1)b.input[k]=source.inL[t];
                if(inputs[k]==2)b.input[k]=source.inR[t];
                if(inputs[k]==5)b.input[k]=b.volts[5];
            }
        };
        return b.processBlock<model,true>(feed,&volts[lane],(prepared&(1u<<lane))!=0);
    }
    bool pitch(unsigned n) noexcept {
        switch(n){
            case 0:return pitch<0,6>();
            case 1:return pitch<1,7>();
            case 2:return pitch<2,8>();
            case 3:return pitch<3,0>();
            case 4:return pitch<4,1>();
            case 5:return pitch<5,2>();
            case 6:return pitch<6,4>();
            case 7:return pitch<7,3>();
            case 8:return pitch<8,5>();
            default:return false;
        }
    }
    void set(unsigned i,Bank::Vec<5> dial,Bank::Vec<64> extras,
             Bank::Vec<7> patched,unsigned left,unsigned right) noexcept {
        auto& b=banks[i];
        const auto& source=sourcesByLane[i];
        b.v=dial;b.e=extras;b.source=source;b.trim.fill(1.);b.patched=patched;
        for(int k=0;k<b.n;k++)b.connected[k]=source[k]!=0;
        auto& c=b.control;
        c[2]=dial[4];c[3]=hz/48000.;c[5]=left;c[6]=right;
        c[8]=b.type>=6||b.type==0||b.type==2;
        if(b.type==3)b.receivers[0]=1;
        if(b.type==6)for(unsigned k=0;k<2;k++){
            auto x=extras[2+k];c[12+k]=x*(.18+.82*x);
        }
        if(b.type==7)c[13]=7;
    }
public:
    AnalogBank() noexcept {
        // Blades
        set(0,{0.54,0.42,0.63,0.46,0.14},{0.4,0.4,0,0.16,0.08,0.43,0.5,0.5,0.5,0.5,0.5,1},
            {1},0,0);
        // Ripples
        set(1,{0.55,0.47,0.24,0.5,0.18},{},
            {1},0,0);
        // Shelves
        set(2,{0.63,0.34,0.74,0.57,0.13},{0.21773750459178126,0.44073976491130645,0.68435948116114,0.8811508921620624,0.42,0.62},
            {1},0,0);
        // Blinds
        set(3,{0.76,0.32,0.85,0.61,0.46},{1,1,1,1,2},
            {1,1,0,1},1,3);
        // Shades
        set(4,{0.76,0.3,0.85,0.5,0.2},{0,0,0,1,1,1},
            {1},0,2);
        // Veils
        set(5,{0.72,0.58,0.43,0.88,0.4},{0,0,0,0,0,0,0,0,0.5},
            {1,1,0,1},1,3);
        // Kinks
        set(6,{1,1,1,1,0.38},{1},
            {1},0,2);
        // Links
        set(7,{1,1,1,1,0.35},{1,1,1},
            {1},3,4);
        // Ears
        set(8,{0.15,0.5,0.5,0.5,0.32},{0,0,1,0,0,0.65,0.38},
            {1},0,0);
        volts[9].fill(5.);
    }
    void reset() noexcept {
        this->~AnalogBank();
        ::new (static_cast<void*>(this)) AnalogBank{};
    }
    bool good() const noexcept {return valid;}
    void setKnobs(unsigned index,const std::array<double,5>& knobs) noexcept {
        if(index>=9)return;
        auto& b=banks[index];
        if(b.v!=knobs){
            b.v=knobs;b.control[2]=knobs[4];
            prepared&=~(1u<<index);
        }
    }
    // A single panel listens to its own monitor pair. The first socket
    // has no receiver. Advance only that circuit and its audition source.
    bool listen(unsigned index,const std::array<double,5>& knobs,double bpm,double level,
                double& gain,float* out,double note) noexcept {
        if(index>=9)return false;
        auto& b=banks[index];
        b.patched[0]=0;
        if(b.type==3)b.receivers[0]=0;
        b.v=knobs;b.control[2]=knobs[4];
        const double frequency=440.*octaveRatio((note-69.)/12.);
        b.control[3]=frequency/48000.;
        if(!render(bpm,index,frequency))return false;
        panel.mixL=b.left;panel.mixR=b.right;
        if(!panel.monitor())return false;
        for(int j=0;j<48;++j){
            gain+=.003*(level-gain);
            out[2*j]=float(std::clamp(double(panel.left[j])*gain,-1.,1.));
            out[2*j+1]=float(std::clamp(double(panel.right[j])*gain,-1.,1.));
        }
        return true;
    }
    bool render(double bpm,unsigned selected=9,double frequency=0.,unsigned mask=511u) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        if(!valid)return false;
        if(!(bpm>0.)||!std::isfinite(bpm))bpm=112.;
        const bool hit=beat>=1.;
        if(hit){beat=0.;age=0;}
        beat+=1./(60000./bpm);
        const double env=.17+.83*std::exp(-double(age)/100.),decay=std::exp(-double(age)/15.);
        ++age;
        auto& source=banks[0];
        if(selected>=9)frequency=hz;
        for(unsigned i=0;i<48;++i){
            phase=sources::wrap(phase+frequency/48000.);
            second=sources::wrap(second+frequency*1.501/48000.);
            seed=1664525u*seed+1013904223u;
            const double v=sources::sine(phase),u=sources::sine(second);
            const double noise=(seed/2147483648.-1.)*decay;
            source.inL[i]=float(std::clamp((.44*v+.22*u+.14*sources::sine(5.*phase))*env+noise*.24,-1.,1.));
            source.inR[i]=float(std::clamp((.48*u+.26*v)*env+noise*.29,-1.,1.));
        }
        // All fixed pitch inputs share this stereo pair. Quantize to the
        // same float first, then convert to volts once per sample.
        if(selected>=9)for(unsigned i=0;i<48;++i){
            source.inL[i]*=5.;source.inR[i]*=5.;
        }
        Clocks clocks;
        for(unsigned n=0;n<9;++n){
            if(selected<9 ? selected!=n : !(mask&(1u<<n)))continue;
            auto& b=banks[n];
            if(n&&selected<9){
                std::copy_n(source.inL.begin(),48,b.inL.begin());
                std::copy_n(source.inR.begin(),48,b.inR.begin());
            }
            b.control[4]=bpm/2880000.;b.control[7]=beat<.45;b.control[11]=hit;
            if(b.type==0)b.control[9]=bpm/(60.*48000.*4.);
            if(selected>=9){
                clocks.advance(b);
                if(!pitch(n)){valid=false;return false;}
                prepared|=1u<<n;
            }else{
                prepared&=~(1u<<n);
                if(!b.process()){valid=false;return false;}
                std::copy_n(b.raw.begin(),48,volts[n].begin());
            }
        }
        return true;
    }
};
}
