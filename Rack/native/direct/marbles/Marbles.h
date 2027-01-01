// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "../Kernels.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>

namespace rack::direct {
// Internal clock with no incoming jacks, recorded steps or learned scales.
// Preserve every original gate and voltage sample for routing and meters.
struct Marbles {
    std::array<float,240> trace{};
    std::array<std::uint8_t,48> gates{};
    // The fifth dial and note affect the local audition oscillators only.
    // Neither enters the voltage or gate jacks.
    std::array<double,5> v{.5,.61,.5,.32,.1};
    double note=52., bpm=112.;
    unsigned mode=0;
    static constexpr std::array<double,28> controls{
        0, .5, .5, 0, 0, .4, 0, 0, 0, 0, 1, 4, 0, 0,
        .5, 0, .5, .5, 0, 2, 0, 0, 1, 0, 0, .5, .502, 0
    };
    std::array<double,28> extras=controls;
    // The first four jacks are X1, X2, X3 and Y, in volts. Entry zero
    // in each trace row is the activity mask, not an audio output.
    // T1, T2 and T3 are independent five-volt gates.
    double voltage(unsigned port,unsigned sample) const noexcept {
        if(sample>=gates.size() || port>=7u)return 0.;
        if(port>=4u)return (gates[sample]&(1u<<(port-4u)))?5.:0.;
        const float value=trace[5u*sample+1u+port];
        return std::isfinite(value)?double(value):0.;
    }
    static unsigned code(double x) noexcept {
        if(!(x>0.))return 0;
        return static_cast<unsigned>(static_cast<float>(std::min(x,1.))*255.f);
    }
    // In the fixed pitch bus only X1 at sample 47 is read. Advance
    // all six clock blocks even in that case. Other routes retain
    // all four voltage traces and every gate for the entire block.
    template<bool finalX1=false>
    void render(Core& core, double tempo=0.) noexcept {
        float* const m=core.mem;
        auto* panel=m+core.controlPtr;
        for(unsigned i=0;i<extras.size();++i)panel[i]=static_cast<float>(extras[i]);
        const bool physical=extras[24]==1;
        if(physical){
            constexpr unsigned div[]={64,48,32,24,16,12,8,6,4,3,2,1};
            for(unsigned k:{5u,6u,16u,17u,18u})panel[k]=code(extras[k])/256.f;
            panel[11]=static_cast<float>(div[(code(extras[26])*12)>>8]);
        }
        const auto effective=tempo>0&&std::isfinite(tempo)?std::clamp(tempo,1.,999.):bpm;
        const float rate=static_cast<float>(physical?120.*extras[25]-60.:
                                           12.*std::log2(effective/(extras[22]?120.:60.)));
        const double dial=v[3]>0.?std::min(v[3],1.):0.;
        const auto length=dial==0.&&extras[21]==1.?1u:2u+static_cast<unsigned>(std::round(14.*dial));
        core.clockFrame(rate,length,float(v[0]),float(v[2]),float(v[1]),mode,
                        [&](unsigned j,unsigned first) noexcept {
            if constexpr(finalX1){
                if(j==40)trace[5*47+1]=m[first+8+5*7+1];
                return;
            }
            std::copy_n(m+first+8,40,trace.data()+5*j);
            for(unsigned i=0;i<8;++i){
                const unsigned n=j+i;
                gates[n]=static_cast<std::uint8_t>(m[core.outGates+i]);
            }
        });
    }
};
}
