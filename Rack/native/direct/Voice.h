// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "marbles/Marbles.h"
#include "Rings.h"
#include "clouds/CloudStage.h"
#include "midi/Keys.h"
#include "Master.h"
#include "expanded/Network.h"
#include "Wiring.h"
namespace rack::direct {
struct Profile {
    std::array<double,5> dial[3]={
        {.5,.61,.5,.32,.1},{.31,.8,.9,.3,.22},{.17,.45,.74,.68,.18}
    };
    double volume=.5;
    bool sync=true,running=false,receive=true;
    unsigned listen=2;
    Wiring wiring=Wiring::initial();
    NetworkPlan network{};
};
struct Starter {
    Core map,strings;
    Clouds buffer;
    Marbles clocks;
    Resonance plate;
    CloudStage grains;
    Master master;
    Keys keys;
    std::array<float,48> volt{},gate{},prior{},a{},b{};
    Profile profile;
    bool rendered=false;
    void configure(const Profile& plan) noexcept {
        // A new strum line starts empty. Gain changes retain its delay.
        if(profile.wiring.triggers!=plan.wiring.triggers)prior.fill(0);
        if(profile.receive!=plan.receive)keys.clearReceiver();
        keys.play(plan.running);
        profile=plan;
        clocks.v=plan.dial[0];plate.v=plan.dial[1];
        const auto& c=plan.dial[2];
        grains.position=c[0];grains.size=c[1];grains.density=c[2];grains.texture=c[3];grains.depth=c[4];
    }
    bool good() const noexcept {return map.good()&&strings.good()&&buffer.good();}
    void reset() noexcept {
        // The receiver can change while playback is stopped. Its history
        // still resets below, but untouched processor memory is pristine.
        if(rendered||!good()){
            map.reset();strings.reset();buffer.reset();
            rendered=false;
        }
        clocks={};plate={};grains={};master={};prior.fill(0);keys.reset();configure(profile);
    }
    template<class Event>
    bool render(float* out,const Event* events,unsigned count,bool running,double tempo) noexcept {
        const auto state=keys.step(events,profile.receive?count:0,running);
        if(state.resetGain)master.gain=0.;
        if(!state.run){std::fill_n(out,96,0.f);return good();}
        const double bpm=profile.sync&&tempo>0&&std::isfinite(tempo)?std::clamp(tempo,1.,999.):112.;
        rendered=true;
        clocks.render(map,bpm);
        if(!map.good())return false;
        profile.wiring.excite(clocks,volt.data(),gate.data(),prior.data());
        plate.render(strings,volt.data(),gate.data(),state.note,state.strike);
        if(!strings.good())return false;
        profile.wiring.feed(clocks,plate,a.data(),b.data());
        grains.render(buffer,a.data(),b.data(),bpm,profile.wiring.right.count!=0);
        master.process(plate.left.data(),plate.right.data(),grains.jacks,profile.listen==1,profile.volume*state.fade,out);
        return good();
    }
};
}
