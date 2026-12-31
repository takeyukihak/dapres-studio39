// SPDX-License-Identifier: AGPL-3.0-only
// Control arithmetic adapted from rings/cv_scaler.cc, © 2015 Emilie Gillet.
// Original MIT notice and ADC details in web/studio/ring-cv-notes.txt.
#pragma once
#include <algorithm>
#include <array>

namespace rack::direct {
// Default firmware response. Centered attenuverters remove the panel
// jack terms. The keyboard pitch and strum cables are handled separately.
// Call at the start of each 24-sample slice, including unedited slices.
struct Panel {
    std::array<float,4> patch{};
    unsigned chord=0;
private:
    std::array<float,4> held{},filtered{};
    float pending=0;
    unsigned phase=0;
    bool active=false;
    static float sample(double x) noexcept {
        return float(unsigned(std::clamp(x*4096.,0.,4095.)))/4096.f;
    }
public:
    void scan(const std::array<double,5>& v) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        held[0]=sample(v[0]);
        if(!active){
            for(unsigned i=1;i<4;++i)held[i]=sample(v[i]);
            filtered=held;
        }else{
            // One conversion every other slice. Slots 3 through 7
            // scan the centered attenuverters, still consuming time.
            if(phase&1u){
                const unsigned slot=phase>>1;
                if(slot>=1&&slot<=3)held[slot]=pending;
                if(slot<3)pending=sample(v[slot+1]);
            }
            for(unsigned i=0;i<4;++i){
                const float step=.01f*(held[i]-filtered[i]);
                filtered[i]+=step;
            }
        }
        phase=(phase+1u)&15u;
        patch=filtered;
        patch[0]=std::min(.9995f,filtered[0]);
        const float value=filtered[0]*10.f;
        const float bias=!active?0.f:(value>float(chord)?-.1f:.1f);
        chord=std::min(10u,unsigned((value+bias)+.5f));
        active=true;
    }
};
}
