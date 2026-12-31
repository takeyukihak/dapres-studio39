// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Kernels.h"
#include "scaler/Panel.h"
#include <array>
#include <algorithm>
#include <cmath>
namespace rack::direct {
// Resonance with unpatched panel inputs and the standard strum and pitch jacks.
struct Resonance {
    std::array<float,48> left{},right{};
    bool high=false;
    unsigned offset=0;
    Panel panel;
    std::array<double,5> v{.31,.8,.9,.3,.22};
    void render(Core& dsp,const float* pitch,const float* strum,double note=46,bool strike=false) noexcept {
        constexpr std::array<float,16> controls={0,0,1,1,0,0,0,0,36,1,1,0,0,0,0,0};
        auto* c=dsp.mem+dsp.controlPtr;
        std::copy(controls.begin(),controls.end(),c);
        int edges[2]={-1,-1};
        for(unsigned k=0;k<48;++k){
            bool next=strum[k]>=(high?.5f:1.f);
            if(next&&!high&&edges[k/24]<0)edges[k/24]=int(k%24);
            high=next;
        }
        if(edges[0]>=0)offset=unsigned(edges[0]);
        else if(edges[1]>=0)offset=24u+unsigned(edges[1]);
        else if(strike)offset=0;
        for(unsigned i=0;i<48;i+=24){
            const int edge=edges[i/24];
            bool fire=edge>=0||(strike&&i==offset-offset%24);
            c[7]=float(i);
            c[13]=edge>=0?float(edge):float(offset%24);
            panel.scan(v);
            c[4]=float(panel.chord);c[6]=0;c[8]=36;c[9]=0;
            const double shift=std::clamp(double(pitch[i])*12.,-96.,96.);
            float n=float(std::clamp(note+shift,12.,105.)+36.-36.);
            unsigned out=dsp.render(panel.patch[3],panel.patch[0],panel.patch[1],panel.patch[2],n,fire,0);
            if(!dsp.good()){left.fill(0);right.fill(0);return;}
            std::copy_n(dsp.mem+out,24,left.data()+i);
            std::copy_n(dsp.mem+out+24,24,right.data()+i);
        }
    }
};
}
