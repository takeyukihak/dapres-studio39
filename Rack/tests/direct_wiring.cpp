// SPDX-License-Identifier: AGPL-3.0-only
#include "Machine.h"
#include "direct/Voice.h"
#include <array>
#include <cmath>
#include <cstring>
#include <iostream>
#include <string>
#include <vector>

namespace {
struct Event {unsigned char status,a,b;};
void replace(std::string& text,const std::string& from,const std::string& to){
    auto i=text.find(from);
    if(i==text.npos)throw std::runtime_error("Incomplete starter");
    text.replace(i,from.size(),to);
}
}
int main(int argc,char** argv){
    if(argc!=2)return 2;
    rack::Machine machine(argv[1]);
    auto seed=machine.open();
    rack::direct::Starter native;
    unsigned active=0,errors=0,frames=0,total=0;
    for(unsigned edit=0;edit<128;++edit){
        auto json=seed;
        rack::direct::Profile plan;
        auto& w=plan.wiring;
        w={};w.lag=edit%49;
        const bool rings=edit%4==1;
        if(rings){plan.listen=1;replace(json,"\"listen\":\"n3\"","\"listen\":\"n2\"");}
        replace(json,"\"key\":\"n2\"","\"key\":\"n2\",\"strumLag\":"+std::to_string(w.lag));
        std::vector<std::string> edges;
        auto append=[&](unsigned id,unsigned lane,const std::string& dest,double gain){
            const bool cloud=dest[0]=='c';
            auto& bus=cloud?(dest=="clouds:6"?w.left:w.right):(dest=="pitch"?w.pitch:w.strum);
            if(!bus.add(lane,gain))throw std::runtime_error("Duplicate lane");
            if(dest=="strum")w.triggers[lane]=id;
            auto a=std::string("{\"id\":\"w")+std::to_string(id)+"\",\"from\":\"n"+(lane<7?"1":"2")+
                "\",\"out\":\""+std::to_string(lane<7?lane:lane-6)+"\",\"to\":\"n"+(cloud?"3":"2")+
                "\",\"input\":\""+dest+"\",\"amount\":"+std::to_string(gain)+"}";
            edges.push_back(a);
        };
        // Change polarity, merge cables, cross L/R and remove one input.
        const unsigned pitch=(edit/3)%7,gate=(edit/4+4)%7;
        if(edit%9)append(1,pitch,"pitch",edit%3==0?-.375:.625);
        if(edit%5==1)append(21,(pitch+1)%7,"pitch",.75);
        append(2,gate,"strum",edit%12==0?0.:edit%12==1?-.5:1.);
        if(edit%11<4)append(22,(gate+2)%7,"strum",.5);
        append(3,edit%2?7:8,"clouds:6",edit%5==1?-.25:1.);
        if(edit%5)append(4,edit%2?8:7,"clouds:7",edit%3?.5:-1.);
        if(edit%4==0)append(5,edit%7,"clouds:6",-.125);
        if(edit%6==1)append(6,edit%7,"clouds:7",.125);
        if(edit%8==3)append(7,edit%2?8:7,"clouds:6",.25);
        if(edit%2)std::reverse(edges.begin(),edges.end());
        std::string cables="[";
        for(auto& e:edges)cables+=(cables.size()==1?"":",")+e;
        auto first=json.find("\"edges\":[")+8;
        json.replace(first,json.find("]",first)-first+1,cables+"]");
        machine.patch(json);native.configure(plan);
        if(edit%41==40){machine.reset();native.reset();}
        unsigned prior=errors;
        for(unsigned n=0;n<40;++n,++total){
            Event e{};
            if(total%217==0)e={144,57,90};
            if(total%217==63)e={224,112,47};
            if(total%217==141)e={128,57,0};
            const auto bpm=90.f+float((total/53)%61);
            auto& io=machine.io;io.fill(0);io[96]=bpm;io[97]=1;io[98]=e.status!=0;
            io[99]=e.status;io[100]=e.a;io[101]=e.b;io[291]=2;machine.render();
            std::array<float,96> out;
            if(!native.render(out.data(),&e,e.status!=0,true,bpm))return 3;
            for(int i=0;i<96;i+=2){
                if(!std::isfinite(out[i])||!std::isfinite(out[i+1])||
                   std::memcmp(io.data()+i,out.data()+i,2*sizeof(float))){
                    if(prior==errors&&errors<5000)
                        std::cerr<<"edit "<<edit<<" tick "<<n<<" frame "<<i/2<<" expected "<<io[i]<<" got "<<out[i]<<"\n";
                    ++errors;
                }
                active+=io[i]!=0||io[i+1]!=0;
                ++frames;
            }
        }
    }
    std::cout<<"edits=128 blocks="<<total<<" frames="<<frames<<" active="<<active<<" differences="<<errors<<std::endl;
    return !active||errors;
}
