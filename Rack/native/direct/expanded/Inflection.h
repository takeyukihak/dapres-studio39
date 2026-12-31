// SPDX-License-Identifier: AGPL-3.0-only
// Inflection control curve and resonator voice, GPL-3.0-or-later.
// See web/studio/inflection-core.js and web/studio/inflection-voice.js.
#pragma once
#include "../Kernels.h"
#include "Analog.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
namespace rack::direct {
// The stock eight-knot score in Resonance mode. Its phase-pair mix
// starts and stays at zero. Other modes and scores use the full graph.
struct CurveVoice {
    Core dsp;
    std::array<float,48> left{},right{};
    struct Shape {
        static constexpr std::array<double,8> h{1.,.76,.41,.89,.71,.20,.82,.53};
        double art=-1.,span=-1.;
        std::array<double,9> low{};
        std::array<bool,9> split{};
        std::array<unsigned,8> steps{};
        std::array<double,8> peak{};
        static double ease(double x) noexcept {return x*x*(3.-2.*x);}
        void reshape(double depth,double range) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
            if(depth==art&&range==span)return;
            art=depth;span=range;
            split[0]=split[8]=true;
            for(int i=1;i<8;++i){
                const double cut=std::clamp(.94-1.04*std::abs(h[i-1]-h[i]),.16,.94);
                split[i]=art>=cut;
                low[i]=split[i]?0.:.5*(h[i-1]+h[i])*(1.-ease(std::pow(art/cut,3.)));
            }
            for(int i=0,j;i<8;i=j){
                double top=h[i];
                for(j=i+1;j<8&&!split[j];++j)top=std::max(top,h[j]);
                for(int k=i;k<j;++k){
                    peak[k]=top;
                    steps[k]=unsigned(std::round(top*span));
                }
            }
        }
        double at(double x,unsigned i,double period)const noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
            const double knot=(i+.5)/8.;
            const bool rising=x<knot;
            const unsigned j=rising?i:i+1;
            const double boundary=j/8.;
            const double u=(x-boundary)/(knot-boundary);
            const double gap=split[j]?std::max(.19*art*art,std::min(.22,32./period)):0.;
            const double q=rising?u/(1.-.957*art*art):(u-gap)/std::min(1.-gap,1.-.924*art*art);
            return low[j]+(h[i]-low[j])*ease(std::clamp(q,0.,1.));
        }
    } shape;
    struct State {
        double phase=0.,cv=0.,motion=0.,pressure=0.,strike=0.,turn=0.,low=0.;
        double dcL=0.,dcR=0.,odd=0.,even=0.,gain=0.;
        unsigned visited=0;
        std::uint32_t grain=11037;
    } state;
    void reset() noexcept {
        dsp.reset();state={};left.fill(0);right.fill(0);
    }
    bool good() const noexcept {return dsp.good();}
    static float safe(double x) noexcept {
        if(!std::isfinite(x))return 0.f;
        return float(std::abs(x)<=.8?x:std::copysign(.8+.175*std::tanh((std::abs(x)-.8)/.175),x));
    }
    static float monitor(double x,double& dc) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        dc+=.0013*(x-dc);
        const double u=x-dc;
        return u==0.?float(u):float(.58*std::tanh(.66*u));
    }
    std::array<double,5> v{.5,.5,.75,.5,1.};
    void listen(double bpm,double note,float* stereo) noexcept {
        process(bpm,note,v);
        for(unsigned i=0;i<48;++i){stereo[2*i]=left[i];stereo[2*i+1]=right[i];}
    }
    void render(double bpm,double pitchBus) noexcept {
        process(bpm,std::clamp(43.+pitchBus*12.,12.,105.),{.5,.5,.75,.5,1.});
    }
    void process(double bpm,double note,const std::array<double,5>& controlsV) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        shape.reshape(controlsV[0],std::round(24.*controlsV[1]));
        auto& s=state;
        const double period=std::max(1.,std::round(240000./(bpm>0?bpm:104.)));
        const auto step=std::min(7u,unsigned(s.phase*8.));
        const unsigned mask=1u<<step;
        const bool edge=!(s.visited&mask)&&shape.split[step];
        s.visited|=mask;
        const double prior=s.cv;
        s.cv=shape.at(s.phase,step,period);
        s.phase+=1./period;
        if(s.phase>=1.-1e-10){s.phase=std::max(0.,s.phase-1.);s.visited=0;}
        const double root=std::round(note);
        const double pitch=std::clamp((root+shape.steps[step])+note-root,30.,78.);
        const double a=std::clamp(s.cv,0.,1.);
        const double u=135.*(s.cv-prior);
        s.motion+=.14*(u/(1.+std::abs(u))-s.motion);
        if(edge)s.pressure=s.strike=std::min(1.,shape.peak[step]*(.5+controlsV[3]));
        const double speed=std::abs(s.motion);
        const double cut=.14+.13*a+.18*speed;
        constexpr double tau=6.283185307179586476925286766559;
        const double inc=tau*(440.*octaveRatio((pitch-69.)/12.))/48000.;
        const double drive=.0095*octaveRatio((48.-pitch)/23.)*(1.+.009*std::max(0.,48.-pitch));
        const double tap=.68*std::clamp(4.*a+1.4*std::max(0.,s.motion),0.,1.);
        const double gain=.083+.08*speed;
        auto* contact=dsp.mem+dsp.bufferPtr;
        for(unsigned k=0;k<48;++k){
            s.grain=1664525u*s.grain+1013904223u;
            s.low+=cut*(s.grain/2147483648.-1.-s.low);
            const double force=prior+(a-prior)*(k+1)/48.;
            s.turn+=inc;if(s.turn>=tau)s.turn-=tau;
            contact[k]=float((s.low*gain+drive*(1.+4.*s.pressure)*std::sin(s.turn))*force+tap*s.low*s.strike);
            s.strike*=.9982;s.pressure*=.99927;
        }
        constexpr std::array<float,16> controls={0,0,1,1,0,2,0,0,36,1,0,0,0,0,0,0};
        auto* c=dsp.mem+dsp.controlPtr;
        std::copy(controls.begin(),controls.end(),c);
        const float brightness=float(.49+.20*a+.16*speed);
        const float damping=float(.47+.17*a);
        const float position=float(.32-.19*s.motion+.07*a);
        for(unsigned i=0;i<48;i+=24){
            c[7]=float(i);c[13]=0;c[6]=0;
            const unsigned q=dsp.render(position,.31f,brightness,damping,float(pitch),edge&&i==0,0);
            if(!dsp.good()){left.fill(0);right.fill(0);return;}
            for(unsigned k=0;k<24;++k){
                const float l=monitor(dsp.mem[q+k],s.dcL),r=monitor(dsp.mem[q+k+24],s.dcR);
                s.odd+=.36*(l-s.odd);s.even+=.36*(r-s.even);
                const float x=float(1.77*s.odd+1.45*s.even);
                const float y=float(1.77*s.odd-1.08*s.even);
                s.gain+=.003*(controlsV[2]-s.gain);
                const double a0=x*s.gain,b0=y*s.gain;
                const double mid=(a0+b0)*.5,side=(a0-b0)*.5*controlsV[4];
                left[i+k]=safe(mid+side);right[i+k]=safe(mid-side);
            }
        }
    }
};
}
