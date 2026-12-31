// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "../Rings.h"
#include "../marbles/Marbles.h"
namespace rack::direct {
struct Twin {
    Core voice,clock;
    Marbles marbles{};
    Panel panel{};
    std::array<double,5> v{.31,.66,.62,.3,.22};
    std::array<std::array<double,48>,2> volts{};
    double beat=0,dc=0;
    bool first=true;
    unsigned age=0,echo=0;
    void reset() noexcept {
        voice.reset();clock.reset();marbles={};panel={};first=true;age=echo=0;beat=dc=0;
    }
    bool good() const noexcept {return voice.good()&&clock.good();}
    bool render(double tempo) noexcept {
        #if defined(__clang__)
        #pragma clang fp contract(off)
        #endif
        bool hit=first||beat>=1.;
        if(hit){age=0;beat=0.;first=false;echo=unsigned(std::floor(v[4]*160+.5));}
        beat+=1./(60000./(tempo>0?tempo:112.));
        bool second=age++==echo&&v[4]>0.;
        constexpr std::array<float,16> controls={0,0,1,1,0,0,0,0,36,1,1,0,0,0,0,0};
        auto* c=voice.mem+voice.controlPtr;
        std::copy(controls.begin(),controls.end(),c);
        marbles.render(clock,tempo);
        for(unsigned i=0;i<48;i+=24){
            panel.scan(v);
            c[4]=float(panel.chord);c[6]=0;c[7]=float(i);c[8]=36;c[9]=0;c[13]=0;
            auto& q=panel.patch;
            const auto out=voice.render(second?1.f-q[3]:q[3],q[0],q[1],q[2],52.f,!i&&(hit||second),0);
            if(!good())return false;
            for(unsigned j=0;j<24;++j){
                const double sample=voice.mem[out+j];
                dc+=.0013*(sample-dc);
                volts[0][i+j]=5.*float(.58*std::tanh(.66*(sample-dc)));
                volts[1][i+j]=marbles.voltage(0,i+j);
            }
        }
        return true;
    }
};
}
