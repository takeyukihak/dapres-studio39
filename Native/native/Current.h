// D’APRÈS / 16 Current. DAW envelope, stereo monitor and rotation adapted
// from Studio 30 tides2-run.js. Original slope generator by Émilie Gillet.
#pragma once
#include "Engine.h"
#include "tides2/poly_slope_generator.h"
#include <algorithm>
#include <cmath>
namespace dapres {
struct Current {
    tides::PolySlopeGenerator generator;
    tides::PolySlopeGenerator::OutputSample out[6]{};
    unsigned cursor=0, age=0;
    int note=48;
    bool held=false;
    float amplitude=0,velocity=0;
    double phase=0,dl=0,dr=0;
    void init() noexcept { generator.Init(); }
    void on(int key,float vel) noexcept {note=key;held=true;velocity=vel;cursor=0;}
    void off(int key) noexcept { if(key==note)held=false; }
    void run(int mode,float midi,float shape,float shift,float width,float smoothness) noexcept {
        stmlib::GateFlags gates[6]{};
        const float f=(440.f/48000.f)*std::exp2((midi-69.f)/12.f);
        generator.Render(tides::RAMP_MODE_LOOPING,tides::OutputMode((mode+2)%4),
            tides::RANGE_AUDIO,f,width,shape,smoothness,shift,gates,nullptr,out,6);
    }
    Stereo next(const Parameters& p,float bend,double bpm) noexcept {
        if(!held && amplitude<.000001f){amplitude=0;return {};}
        const auto& c=p.control;
        if(!cursor)run(p.mode,float(note)+bend,c[0],c[1],.5f,.5f);
        const auto& o=out[cursor];
        cursor=(cursor+1)%6;
        // The stereo rotation advances continuously and is independent of
        // host buffer length, as is the 6-frame native oscillator block.
        phase+=c[4]*bpm/(112.*60000.);
        phase-=std::floor(phase);
        double l=0,r=0;
        for(int h=0;h<4;++h){
            double pan=.5+.5*std::sin(6.283185307179586*(h*.25+phase));
            double y=o.channel[h]*.15*.8*(h%2?c[2]:1.-c[2]);
            l+=y*(1.-c[3]*pan);r+=y*(1.-c[3]+c[3]*pan);
        }
        dl+=.0013*(l-dl);dr+=.0013*(r-dr);
        amplitude+=((held?velocity:0.f)-amplitude)*(held?.012f:.0018f);
        return {float(.9*amplitude*(l-dl)),float(.9*amplitude*(r-dr))};
    }
};
}
