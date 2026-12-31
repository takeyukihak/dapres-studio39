// SPDX-License-Identifier: AGPL-3.0-only
#include "Machine.h"
#include "direct/Voice.h"
#include <array>
#include <cmath>
#include <cstring>
#include <iostream>
#include <string>

namespace {
struct Event {unsigned char status,a,b;};
void replace(std::string& json,const std::string& key,const std::string& value) {
    const auto token="\""+key+"\":";
    auto p=json.find(token);
    if(p==std::string::npos)throw std::runtime_error("Missing "+key);
    p+=token.size();
    json.replace(p,json.find_first_of(",}",p)-p,value);
}
}
int main(int argc,char** argv){
    if(argc<2||argc>3)return 2;
    const int mode=argc==3?std::stoi(argv[2]):2;
    rack::Machine reference(argv[1]);
    const auto original=reference.open();
    rack::direct::Starter native;
    rack::direct::Profile plan;
    unsigned errors=0,active[2]{},total[2]{},switches=0;
    for(int edit=0;edit<16;++edit){
        const bool rings=(edit&1)!=0;
        const bool mute=edit==7||edit==8;
        const double volume=edit<6?.5:edit==9?1.:.25;
        std::string json=original;
        replace(json,"listen",rings?"\"n2\"":"\"n3\"");
        replace(json,"muted",mute?"true":"false");
        replace(json,"volume",std::to_string(volume));
        plan.listen=rings?1:2;
        plan.volume=mute?0.:volume;
        reference.patch(json);
        native.configure(plan);
        if(edit==13){reference.reset();native.reset();}
        if(edit)++switches;
        // Short changes expose an accidental reset of the monitor filter.
        const unsigned blocks=edit==0?343:edit==1?211:edit==3||edit==4?1:69;
        for(unsigned step=0;step<blocks;++step){
            const bool running=edit!=10&&edit!=11;
            const float bpm=edit<8?112.f:91.25f;
            Event e{};
            if(edit==5&&step==17)e={144,53,98};
            if(edit==6&&step==12)e={224,21,65};
            if(edit==9&&step==11)e={176,120,0};
            if(edit==11&&step==36)e={144,60,77};
            if(edit==12&&step==41)e={128,60,0};
            auto& io=reference.io;
            io.fill(0);io[96]=bpm;io[97]=running;io[98]=e.status!=0;
            io[99]=e.status;io[100]=e.a;io[101]=e.b;io[291]=mode;
            reference.render();
            std::array<float,96> out;
            if(!native.render(out.data(),&e,e.status!=0,running,bpm))return 3;
            for(unsigned i=0;i<96;i+=2){
                ++total[rings];
                active[rings]+=out[i]!=0||out[i+1]!=0;
                if(!std::isfinite(out[i])||!std::isfinite(out[i+1])||
                   std::memcmp(io.data()+i,out.data()+i,2*sizeof(float))){
                    if(!errors)std::cerr<<"First difference at edit "<<edit<<" block "<<step<<" frame "<<i/2
                        <<" reference "<<io[i]<<' '<<io[i+1]<<" actual "<<out[i]<<' '<<out[i+1]<<'\n';
                    ++errors;
                }
            }
        }
    }
    std::cout<<"mode="<<mode<<" changes="<<switches<<" rings="<<total[1]<<" clouds="<<total[0]
             <<" audible-rings="<<active[1]<<" audible-clouds="<<active[0]<<" differences="<<errors<<'\n';
    return !active[0]||!active[1]||errors;
}
