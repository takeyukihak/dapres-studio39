// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <algorithm>
#include <cmath>

namespace rack::direct {
struct Master {
    double gain=0.,dc[2][2]{};
    // Listen takes the instrument's own stereo monitor, before cable
    // voltage and attenuation. Both DC filters advance on every block,
    // even when the other instrument is selected. The gain is shared.
    void process(const float* ringsL,const float* ringsR,const float clouds[2][48],
                 bool listenRings,double volume,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        for(int i=0;i<48;++i){
            gain+=.003*(volume-gain);
            for(int ch=0;ch<2;++ch){
                const double r=ch?ringsR[i]:ringsL[i],c=clouds[ch][i];
                dc[0][ch]+=.0013*(r-dc[0][ch]);
                dc[1][ch]+=.0013*(c-dc[1][ch]);
                const double y=listenRings?r-dc[0][ch]:c-dc[1][ch];
                const float monitor=y==0?float(y):float(.58*std::tanh(.66*y));
                stereo[2*i+ch]=float(std::clamp(double(monitor)*gain,-1.,1.));
            }
        }
    }
};
}
