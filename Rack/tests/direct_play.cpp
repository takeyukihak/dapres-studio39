// SPDX-License-Identifier: AGPL-3.0-only
#include "Machine.h"
#include "direct/Playback.h"
#if defined(RACK_PLAY_SELECTOR)
#include "direct/Select.h"
#endif
#include <array>
#include <cmath>
#include <cstring>
#include <initializer_list>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

namespace {
struct Event { unsigned char status,a,b; };
void replace(std::string& text,const std::string& key,const std::string& value){
    const auto token="\""+key+"\":";
    auto i=text.find(token);
    if(i==text.npos)throw std::runtime_error("Missing "+key);
    i+=token.size();
    text.replace(i,text.find_first_of(",}",i)-i,value);
}
}
int main(int argc,char** argv){
    if(argc!=2)return 2;
    rack::Machine reference(argv[1]);
    const auto initial=reference.open();
#if defined(RACK_PLAY_SELECTOR)
    rack::direct::Select select(initial);
    for(const auto& invalid:{"0","1","null","\"true\""}){
        auto json=initial;
        replace(json,"running",invalid);
        rack::direct::Profile p;
        if(select.compile(juce::JSON::parse(juce::String::fromUTF8(json.c_str())),p))
            throw std::runtime_error("Non-boolean playback flag accepted");
    }
#endif
    auto live=std::make_unique<rack::direct::Playback>();
    rack::direct::Profile plan;
    unsigned boundary=0,tick=0,edits=0,errors=0,quiet=0,local=0,both=0,host=0,held=0,panics=0;
    auto edit=[&](bool run,unsigned listen,bool sync=true){
        auto json=initial;
        replace(json,"running",run?"true":"false");
        replace(json,"listen",listen==1?"\"n2\"":"\"n3\"");
        replace(json,"sync",sync?"true":"false");
        replace(json,"view",edits%2?"\"hardware\"":"\"imprint\"");
        const auto saved=reference.patch(json);
        if(saved.find(run?"\"running\":true":"\"running\":false")==saved.npos)
            throw std::runtime_error("Incorrect saved playback state");
#if defined(RACK_PLAY_SELECTOR)
        if(!select.compile(juce::JSON::parse(juce::String::fromUTF8(json.c_str())),plan)||
           plan.running!=run||plan.listen!=listen||plan.sync!=sync)
            throw std::runtime_error("Play did not stay on the direct path");
#else
        plan.running=run;plan.listen=listen;plan.sync=sync;
#endif
        live->post(&plan,boundary);
        ++edits;
    };
    auto render=[&](unsigned length,bool transport,std::initializer_list<Event> events={},
                    bool silent=false,bool panic=false){
        if(panic)++panics;
        for(unsigned n=0;n<length;++n,++tick,++boundary){
            const float tempo=93.75f+float((boundary/131)%50);
            auto& io=reference.io;
            io.fill(0);io[96]=tempo;io[97]=transport;io[291]=2;
            const unsigned count=n?0u:unsigned(events.size());
            io[98]=panic&&!n?16:count;
            for(unsigned k=0;k<unsigned(io[98]);++k){
                const auto note=panic?Event{static_cast<unsigned char>(176+k),120,0}:events.begin()[k];
                io[99+3*k]=note.status;io[100+3*k]=note.a;io[101+3*k]=note.b;
            }
            reference.render();
            live->render(boundary,tick,events.begin(),count,panic&&!n,tempo,transport);
            if(!live->owns(tick))throw std::runtime_error("Lost a direct interval");
            for(int j=0;j<48;++j){
                const float l=io[2*j],r=io[2*j+1];
                const float x[2]={live->at(tick*48+j,0),live->at(tick*48+j,1)};
                if(!std::isfinite(l+r)||!std::isfinite(x[0]+x[1])||
                   std::memcmp(io.data()+2*j,x,sizeof(x))){
                    if(!errors)std::cerr<<"First difference at tick "<<boundary<<" sample "<<j
                        <<" edit "<<edits<<" reference "<<l<<' '<<r<<" direct "<<x[0]<<' '<<x[1]<<'\n';
                    ++errors;
                }
                if(silent){
                    if(l||r)throw std::runtime_error("Stop did not silence the reference");
                    ++quiet;
                }
                if(l||r)++(plan.running?(transport?both:local):(transport?host:held));
            }
        }
    };
    const Event on{144,62,96},off{128,62,0},bend{224,17,82},pedal{176,64,127},lift{176,64,0};
    const Event high{159,74,113},up{143,74,0},down{239,65,54},reset{191,121,0};
    for(const unsigned listen:{2u,1u}){
        const unsigned other=3-listen;
        edit(true,listen);render(240,false);
        edit(false,listen);render(12,false,{},true);
        // Stop must leave physically held and pedal-held notes audible.
        edit(true,listen);render(27,false,{on,bend});
        edit(false,listen);render(31,false);
        render(17,false,{pedal,off});edit(true,other);render(48,false);
        edit(false,listen);render(23,false);
        render(10,false,{lift});edit(true,listen);render(39,false);
        edit(false,listen);render(9,false,{},true);
        // A start edge in one clock can occur while the other keeps
        // sounding. Clear the last released pitch and wheel on each.
        edit(true,listen);render(21,true,{high,down});
        render(7,true,{up});render(4,false);render(44,true);
        edit(false,listen);render(31,true,{on,bend});
        render(6,true,{off});edit(true,other,false);render(61,true);
        edit(false,listen);render(20,true);render(11,false,{},true);
        // Preserve both panel transitions, even before the next render.
        render(12,false,{high,down});render(4,false,{up});
        edit(true,listen);edit(false,listen);render(9,false,{},true);
        // Mute only the cancelled channel. Panic clears all 16, but
        // neither command stops independent panel playback.
        edit(true,listen);render(51,false,{on,bend,high,down});
        render(14,false,{reset,up});render(9,false,{high,{191,123,0}});
        render(13,false,{high,{191,120,0}});
        render(61,false,{},false,true);
        edit(false,listen);render(12,false,{},true);
        // Stop during a held gate must allow its later normal release
        // to decay through the final fade after host playback stops.
        edit(true,other);render(17,false,{on,bend});
        edit(false,listen);render(18,true);
        render(1,true,{off});render(1200,false);render(8,false,{},true);
        edit(true,listen,false);render(31,false);
        reference.reset();live->reset();tick=0;
        render(171,false);
        edit(false,listen);render(7,false,{},true);
    }
    std::cout<<"Play edits="<<edits<<" blocks="<<boundary<<" stereo frames="<<boundary*48
             <<" local="<<local<<" host="<<host<<" together="<<both<<" MIDI="<<held
             <<" stopped="<<quiet<<" panic="<<panics<<" differences="<<errors<<std::endl;
    return !local||!host||!both||!held||!quiet||errors?1:0;
}
