// SPDX-License-Identifier: AGPL-3.0-only
#include <array>
#include <cstdio>
#include <memory>
#include <cmath>
#include <cstring>
#include "direct/expanded/Analog.h"

// Run the nine default circuits through the full panel processor in
// isolation. The rack must retain all 48 voltage samples, including the
// first interval following restoration and changes to the beat period.
int main(){
    using Bank=rack::direct::AnalogBank;
    auto rack=std::make_unique<Bank>();
    auto controls=std::make_unique<std::array<Bank,9>>();
    const double hz=440.*std::exp2((52.-69.)/12.);
    constexpr double rate[]={1.,59.7513,110.,98.88,137.625,144.38,999.,0.,112.};
    unsigned checks=0;
    for(unsigned mask=0;mask<512;mask++){
        rack->reset();
        for(auto& voice:*controls)voice.reset();
        unsigned duration=mask==511?10000:64;
        for(unsigned step=0;step<duration;step++){
            double bpm=rate[(step%5==1?step:step/127)%9];
            if(!rack->render(bpm,9,0.,mask))return 2;
            for(unsigned k=0;k<9;k++)if(mask&(1u<<k)){
                auto& baseline=(*controls)[k];
                if(!baseline.render(bpm,k,hz))return 3;
                for(unsigned j=0;j<48;j++){
                    auto& a=baseline.volts[k][j];auto& b=rack->volts[k][j];
                    if(!std::isfinite(a)||std::memcmp(&a,&b,sizeof(double))){
                        std::fprintf(stderr,"mask=%u step=%u lane=%u sample=%u panel=%.16g rack=%.16g\n",mask,step,k,j,a,b);
                        return 4;
                    }
                    ++checks;
                }
            }
            for(double v:rack->volts[9]){if(v!=5.)return 5;++checks;}
        }
    }
    std::printf("masks=512 fullBlocks=10000 checked=%u differences=0\n",checks);
}
