// 06 Contact. The direct 96-frame Warps path, with Studio's Exchange input matrix.
// Main and Aux are returned on L/R. Internal oscillators fade out on a silent bus.
#pragma once
#include "warps/dsp/modulator.h"
#include <algorithm>
#include <cmath>
namespace dapres {
struct Contact {
    warps::Modulator dsp;
    warps::ShortFrame in[96]{},out[96]{};
    int idx=0;
    float envelope=0,cosine=.625f,sine=0,last=-1;
    float gate[96]{};
    void init(){dsp.Init(96000.f);}
    Stereo next(Stereo x, const Parameters& p){
        auto& c=p.control;
        if(last!=c[4]){
            last=c[4];
            cosine=.625f*std::cos(last*1.570796327f);
            sine=.625f*std::sin(last*1.570796327f);
        }
        auto q=[](float z){return int16_t(std::clamp(z,-1.f,1.f)*31000);};
        in[idx]={q(cosine*x.l+sine*x.r),q(cosine*x.r-sine*x.l)};
        float g=gate[idx]/32768.f;
        Stereo y{out[idx].l*g,out[idx].r*g};
        envelope=std::max(envelope*.9998f,std::min(1.f,2000*std::max(std::abs(x.l),std::abs(x.r))));
        if(envelope<1.e-7f)envelope=0;
        gate[idx]=std::min(1.f,4*envelope);
        if(++idx==96){
            idx=0;
            dsp.set_easter_egg(p.mode>=4);
            auto* a=dsp.mutable_parameters();
            a->carrier_shape=p.mode%4;
            a->frequency_shift_pot=c[0];a->frequency_shift_cv=0;a->phase_shift=0;
            a->channel_drive[0]=c[2];a->channel_drive[1]=c[3];
            a->modulation_algorithm=c[0];a->modulation_parameter=c[1];a->note=48;
            dsp.Process(in,out,96);
        }
        return y;
    }
};
}
