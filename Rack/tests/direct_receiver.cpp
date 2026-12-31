// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <thread>
#include <vector>
#include <memory>
#include <iostream>
#include <stdexcept>
#include <string>
#include <algorithm>
static std::atomic<bool> hold{false},parked{false};
static void stopWorker(const std::atomic<bool>& quit) {
    if(!hold)return;
    parked=true;
    while(hold&&!quit)std::this_thread::sleep_for(std::chrono::microseconds(100));
    parked=false;
}
#define RACK_WORKER_TEST stopWorker
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST
#if defined(RACK_PLAY_SELECTOR)
#include "direct/Select.h"
#endif
static void require(bool value,const char* why){
    if(!value)throw std::runtime_error(why);
}
static std::string replace(std::string p,const std::string& name,const std::string& value){
    const auto token="\""+name+"\":";
    auto start=p.find(token);
    require(start!=p.npos,"missing field");
    start+=token.size();
    p.replace(start,p.find_first_of(",}",start)-start,value);
    return p;
}
static std::string set(const std::string& p,const char* field,const char* text){
    return replace(p,field,std::string("\"")+text+"\"");
}
static int compare(rack::Stream& engine,const std::string& stock,int rate,int mode){
    auto* s=&engine;
    const auto off=set(stock,"midi","off"), on=set(stock,"midi","n2");
    const auto page=set(off,"view","imprint"),ring=set(page,"listen","n2");
#if defined(RACK_PLAY_SELECTOR)
    rack::direct::Select routes(stock);
    auto select=[&](const std::string& raw,rack::direct::Profile& p){
        return routes.compile(juce::JSON::parse(juce::String::fromUTF8(raw.c_str())),p);
    };
    rack::direct::Profile plan;
    for(auto bad:{set(off,"midi","n1"),set(off,"midi","n3"),set(off,"midi","n20"),
        set(off,"listen","n1"),set(off,"input","unmapped"),replace(off,"midi","true"),replace(off,"amount","1.2"),
        off.substr(0,off.size()-1)+",\"actions\":[]}"})
        require(!select(bad,plan),"unsupported routing accepted");
    // Two cables satisfy the initial shape check for pitch networks.
    // A rejected plan must not carry voice keys into the starter route.
    auto sparse=juce::JSON::parse(juce::String::fromUTF8(off.c_str()));
    auto* edges=sparse.getDynamicObject()->getProperty("edges").getArray();
    require(edges&&edges->size()==4,"invalid starter shape");
    edges->remove(3);edges->remove(0);
    plan.network.keys[7]=91;
    require(routes.compile(sparse,plan)&&!plan.receive&&!plan.network.count&&
            std::all_of(plan.network.keys.begin(),plan.network.keys.end(),[](auto k){return k==0;}),
            "stale pitch network");
    for(auto ok:{stock,on,off,page,ring})
        require(select(ok,plan)&&!plan.network.count&&plan.receive==(ok==stock||ok==on),"starter selection failed");
#endif
    const int length=rate*36/100,bounce=rate*10/100;
    std::vector<float> ref;
    int first=-1,liveDiff=0,bounceDiff=0,active=0;unsigned missed=0;
    for(int pass=0;pass<2;pass++){
        const int delay=s->prepare(rate,127,true);
        const auto apply=[&](const std::string& patch,bool recall=false){
            rack::direct::Profile p;
#if defined(RACK_PLAY_SELECTOR)
            require(select(patch,p),"could not hydrate");
#else
            p.receive=patch==on||patch==stock;
            p.listen=patch==ring?1:2;
#endif
            s->apply(patch,patch,recall,{},recall,pass?&p:nullptr);
        };
        apply(mode==1||mode==3?stock:off,true);
        require(s->status().empty(),"restore failed");
        if(pass){
            hold=true;s->snapshot();
            for(int wait=0;wait<3000&&!parked;wait++)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            require(parked,"missing worker pause");
        }
        const int n=length+delay+bounce;
        if(!pass)ref.resize(2*n);
        for(int i=0;i<n;i++){
            if(i==length){
                if(pass){require(parked,"worker escaped");hold=false;}
                s->finishOfflineBlock();
                if(pass)missed=s->misses();
                const auto status=s->status();
                require(pass?status.find("overrun")!=std::string::npos:status.empty(),"unexpected state");
            }
            auto note=[&](int ch,int key){s->event(144+ch,key,89);};
            if(i==14)note(15,76);
            if(i==rate/50+1)s->event(239,18,112);
            if(i==rate/25+1)s->event(191,64,127);
            if(i==rate/20+2)s->event(143,76,0);
            if(i==rate/10+1){
                note(0,35);
                if(!mode)apply(page);
                else if(mode==1||mode==3)apply(off);
                else if(mode==2){apply(on);note(15,92);}
                else if(mode==4){apply(on);apply(off);}
                else if(mode==5){for(int j=0;j<69;j++)note(3,57);apply(on);}
            }
            if(i==rate*13/100+5)note(15,71);
            if(i==rate*16/100+3)s->event(143,71,0);
            if(i==rate/5+1){
                if(!mode)apply(ring);
                else if(mode==1){note(15,48);apply(on);note(0,89);}
                else if(mode==2){apply(off);note(15,36);}
                else if(mode==3){apply(stock);note(15,42);}
                else if(mode==4){apply(on);note(15,42);apply(off);apply(stock);}
            }
            if(i==rate*25/100+3)s->event(176,123,0);
            if(i==rate*27/100+3)s->event(191,123,0);
            float l=0,r=0;
            s->sample(l,r,110.f,mode!=3,!pass||i>=length);
            if(!pass){
                ref[2*i]=l;ref[2*i+1]=r;
                if(i<length&&(l||r))active++;
            }else if(l!=ref[2*i]||r!=ref[2*i+1]){
                if(first<0)first=i;
                (i<length+delay?liveDiff:bounceDiff)++;
            }
        }
        s->finishOfflineBlock();
        require(s->status().empty(),"unexpected end state");
    }
    std::cout<<"rate="<<rate<<" mode="<<mode<<" active="<<active<<" missed="<<missed
             <<" liveDiff="<<liveDiff<<" bounceDiff="<<bounceDiff<<" first="<<first<<std::endl;
    return !missed||!active||liveDiff||bounceDiff;
}
int main(int argc,char** argv){
    if(argc!=2)return 2;
    auto stream=std::make_unique<rack::Stream>(argv[1],rack::Ensemble::Scheduling::serial);
    const auto stock=stream->patch();
    int errors=0;
    for(int rate:{48000,44100,96000})for(int mode=0;mode<6;mode++)errors+=compare(*stream,stock,rate,mode);
    return errors?1:0;
}
