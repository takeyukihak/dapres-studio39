// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Pair.h"
#include "Analog.h"
#include "../Rings.h"
#include "../marbles/Marbles.h"
namespace rack::direct {
struct Twin {
    Core voice,clock;
    Marbles marbles{};
    Panel panel{};
    std::array<double,5> v{.31,.66,.62,.3,.22};
    std::array<std::array<double,48>,2> volts{};
    double beat=0,dc=0,other=0;
    std::array<double,3> phase{};
    std::array<float,3> envelope{};
    bool first=true;
    unsigned age=0,echo=0;
    void reset() noexcept {
        voice.reset();clock.reset();marbles={};panel={};first=true;age=echo=0;beat=dc=other=0;phase={};envelope={};v={.31,.66,.62,.3,.22};
    }
    bool good() const noexcept {return voice.good()&&clock.good();}
    bool clockPitch(double tempo) noexcept {
        marbles.render<true>(clock,tempo);
        if(!clock.good())return false;
        volts[1][47]=marbles.voltage(0,47);
        return true;
    }
    // A pitch cable on Rings is sampled at the start of each half-block.
    // Retain the two signal lanes, including the delayed second strike.
    template<bool finalOnly=false,bool withClock=true>
    bool render(double tempo,float* stereo=nullptr,double note=52.,
                const double* pitch=nullptr,double amount=0.) noexcept {
        #if defined(__clang__)
        #pragma clang fp contract(off)
        #endif
        bool hit=first||beat>=1.;
        if(hit){age=0;beat=0.;first=false;echo=unsigned(std::round(v[4]*160.));}
        beat+=1./(60000./(tempo>0?tempo:112.));
        bool second=age++==echo&&v[4]>0.;
        constexpr std::array<float,16> controls={0,0,1,1,0,0,0,0,36,1,1,0,0,0,0,0};
        auto* c=voice.mem+voice.controlPtr;
        std::copy(controls.begin(),controls.end(),c);
        if(withClock&&!stereo)marbles.render<finalOnly>(clock,tempo);
        for(unsigned i=0;i<48;i+=24){
            panel.scan(v);
            c[4]=float(panel.chord);c[6]=0;c[7]=float(i);c[8]=36;c[9]=0;c[13]=0;
            auto& q=panel.patch;
            const double offset=pitch?double(float(pitch[i]*amount))*12.:0.;
            const double key=std::clamp(note+std::clamp(offset,-96.,96.),12.,105.);
            const auto out=voice.render(second?1.f-q[3]:q[3],q[0],q[1],q[2],float(key+36.-36.),!i&&(hit||second),0);
            if(!good())return false;
            for(unsigned j=0;j<24;++j){
                const double sample=voice.mem[out+j];
                if(finalOnly&&i+j!=47){
                    dc+=.0013*(sample-dc);
                    continue;
                }
                const float value=lead::monitor(sample,dc);
                if(stereo){
                    stereo[2*(i+j)]=value;
                    stereo[2*(i+j)+1]=lead::monitor(voice.mem[out+j+24],other);
                }else{
                    volts[0][i+j]=5.*value;
                    if constexpr(withClock)volts[1][i+j]=marbles.voltage(0,i+j);
                }
            }
        }
        return true;
    }
    // Clock voltages are heard through the three decaying test tones
    // on the monitor. The voltage outputs are independent of that mix.
    void listen(double tempo,double note,float* stereo) noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        marbles.v=v;
        marbles.render(clock,tempo);
        if(!clock.good())return;
        const double f=440.*octaveRatio((note-69.)/12.);
        for(int i=0;i<48;i++){
            const float* row=&marbles.trace[5*i];
            const auto mask=unsigned(row[0]);
            double left=0.,right=0.;
            for(int h=0;h<3;++h){
                if(mask&(1u<<h))envelope[h]=1;
                const double hz=f*.6674*std::pow(2.,h+(double(row[h+1])-1.)*(1.-2.*v[4]));
                phase[h]=sources::wrap(phase[h]+std::min(hz,18000.)/48000.);
                const double tone=sources::sine(phase[h])*envelope[h]*.43;
                left+=tone*(1.-h*.32);right+=tone*(.36+h*.32);
                envelope[h]=float(envelope[h]*.99953);
            }
            stereo[2*i]=lead::monitor(left,dc);
            stereo[2*i+1]=lead::monitor(right,other);
        }
    }
};
}
