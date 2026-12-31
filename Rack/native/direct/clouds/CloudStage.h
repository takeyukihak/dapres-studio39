// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>

namespace rack::direct {
// The input bus carries voltages already rounded at the jacks.
// With no right input the left bus also drives the right channel.
struct CloudStage {
    double beat=0;
    std::uint64_t ms=0;
    float jacks[2][48]{};
    // Controls match the default non-legacy, two-input Clouds patch.
    double note=60,position=.17,size=.45,density=.74,texture=.68,depth=.18;
    double inputLevel=.55;
    float controls[28]{0,.52f,.8f,0,0,0,.55f};
    unsigned mode=0;
    bool freeze=false;
    template<class Kernel>
    void render(Kernel& dsp,const float* inputL,const float* inputR,double bpm,bool rightPatched) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        if(!(bpm>0))bpm=112.;
        const bool hit=!ms||beat>=1.;
        if(hit)beat=0.;
        beat+=1./(60000./bpm);
        const double wave=std::sin(6.28318530717958647692*(bpm/112.*double(ms)*.00029));
        const double pos=std::clamp(position+depth*.4*wave,0.,1.);
        ++ms;

        std::copy_n(controls,28,dsp.mem+dsp.controlPtr);
        dsp.mem[dsp.controlPtr+6]=float(inputLevel);
        dsp.trim[11]=0;
        std::fill_n(dsp.pins,11,0.f);
        dsp.pins[1]=hit?5.f:0.f;
        dsp.pins[6]=inputL[0];
        dsp.pins[7]=inputR[0];
        dsp.pins[10]=float(2|64|(rightPatched?128:0));
        const double scale=(3.3+50.*std::pow(inputLevel,3.321928094887362))/8.3*.2;
        for(int ch=0;ch<2;++ch){
            const auto* jack=ch?inputR:inputL;
            auto* input=dsp.mem+dsp.inputPtr+96*ch;
            for(int k=0;k<32;++k){
                const int i=k*3/2;
                const double x=jack[i];
                const double y=(k&1)?(x+jack[i+1])*.5:x;
                input[k]=float(std::clamp(y*scale,-1.,1.));
            }
        }
        const auto q=dsp.run(note,pos,size,density,texture,mode,freeze,hit);
        for(int i=0;i<48;++i){
            const int k=i*2/3;
            const double ratio=k==31?0.:i*2./3-k;
            for(int ch=0;ch<2;++ch){
                const auto* source=dsp.mem+q+96*ch;
                const double a=source[k];
                jacks[ch][i]=float(a+(source[k+1]-a)*ratio);
            }
        }
    }
};
}
