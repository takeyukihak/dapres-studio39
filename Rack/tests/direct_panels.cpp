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
#include "direct/Select.h"

namespace {
using namespace rack::direct;
using juce::JSON;
using juce::String;
using juce::var;
var scene(const var& presets,int slot,bool linked) {
    String s=R"({"version":1,"midi":"off","view":"hardware","listen":"n1","volume":0.47,"running":true,"nodes":[{"key":"n1","p":)";
    s+=JSON::toString(presets[slot],true,17)+"}";
    if(linked){
        s+=",{\"key\":\"n2\",\"p\":"+JSON::toString(presets[0],true,17)+"}";
        s+=R"(],"edges":[{"id":"w1","from":"n2","to":"n1","out":"0","input":"pitch","amount":0.035}]})";
    }else s+=R"(],"edges":[]})";
    auto doc=JSON::parse(s);
    if(linked){
        auto* a=doc["nodes"][0]["p"].getDynamicObject();
        a->setProperty("note",54);
        a->getProperty("v").getArray()->set(0,.571);
        doc["nodes"][1]["p"].getDynamicObject()->setProperty("note",48);
    }
    return doc;
}
void expectPanel(bool ok,const char* reason){if(!ok){hold=false;throw std::runtime_error(reason);}}
int runPanel(rack::Stream& s,const Select& routes,const var& presets,int slot,bool linked,int rate){
    const int count=rate*36/100;
    std::vector<float> reference;
    int liveDiff=0,bounceDiff=0,active=0,first=-1;
    unsigned missing=0;
    for(int live=0;live<2;live++){
        auto doc=scene(presets,slot,linked);
        auto send=[&](bool recall){
            Profile plan;
            const auto text=JSON::toString(doc,true,17);
            expectPanel(routes.compile(JSON::parse(text),plan)&&plan.network.panel==unsigned(slot)&&
                  !!plan.network.keys[0]==(linked||slot==0),"incorrect panel selection");
            auto raw=text.toStdString();
            s.apply(raw,raw,recall,{},recall,live?&plan:nullptr);
        };
        const int latency=s.prepare(rate,1024,true);
        send(true);
        expectPanel(s.status().empty(),"panel restore");
        // The probability gates and the random clock may start with
        // a rest. Run their clocks before parking the worker so the
        // comparison must contain audible strikes in every rate.
        if(slot==9||slot==18){
            for(int i=0;i<rate*36/100;++i){
                float l,r;s.sample(l,r,110.f,true,true);
                if(i%512==511)s.finishOfflineBlock();
            }
            s.finishOfflineBlock();
            expectPanel(s.status().empty(),"clock start");
        }
        if(live){
            hold=true;s.snapshot();
            for(int k=0;k<5000&&!parked;k++)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            expectPanel(parked,"worker did not park");
        }
        const int frames=count+latency+rate/10;
        if(!live)reference.resize(2*frames);
        for(int i=0;i<frames;i++){
            if(i==count){
                if(live){expectPanel(parked,"worker resumed early");hold=false;}
                s.finishOfflineBlock();
                const auto missed=s.misses();
                if(live)missing=missed;
                auto status=s.status();
                expectPanel(live?(missed&&status.find("overrun")!=std::string::npos):(!missed&&status.empty()),"unexpected worker status");
            }
            if(i==count/3){
                doc.getDynamicObject()->setProperty("view","imprint");
                doc["nodes"][0]["p"].getDynamicObject()->getProperty("v").getArray()->set(1,.625);
                doc["nodes"][0]["p"].getDynamicObject()->setProperty("note",63);
                send(false);
            }
            if(i==2*count/3){
                doc.getDynamicObject()->setProperty("volume",.67);
                if(linked)doc["edges"][0].getDynamicObject()->setProperty("amount",-.125);
                send(false);
            }
            if(i==34)s.event(144,61,95);
            if(i==count/2)s.event(128,61,0);
            float l,r;s.sample(l,r,i<count/2?110.f:93.375f,true,!live||i>=count);
            if(!live){
                reference[2*i]=l;reference[2*i+1]=r;
                if(i<count&&(l||r))active++;
            }else if(l!=reference[2*i]||r!=reference[2*i+1]){
                if(first<0)first=i;
                (i<count+latency?liveDiff:bounceDiff)++;
            }
        }
        s.finishOfflineBlock();
        expectPanel(s.status().empty(),"late worker after restart");
    }
    std::cout<<"slot="<<slot<<" linked="<<linked<<" rate="<<rate<<" sourceLate="<<missing
             <<" active="<<active<<" liveDiff="<<liveDiff<<" bounceDiff="<<bounceDiff<<" first="<<first<<std::endl;
    return !active||!missing||liveDiff||bounceDiff;
}
}
int main(int argc,char**argv){
    if(argc!=2)return 2;
    auto player=std::make_unique<rack::Stream>(argv[1],rack::Ensemble::Scheduling::serial);
    Select selector(player->patch());
    auto presets=JSON::parse(networkDefaults);
    int errors=0;
    Profile duplicate;
    expectPanel(selector.compile(scene(presets,0,true),duplicate)&&duplicate.network.keys[NetworkPlan::secondLead],"missing second lead");
    for(int k=0;k<29;k++){
        for(int j=0;j<15;++j){
            Profile plan;
            auto p=scene(presets,k,j<7||j>11);
            auto* root=p.getDynamicObject();
            auto* e=(j<7||j>11)?p["edges"][0].getDynamicObject():nullptr;
            switch(j){
                case 0:root->setProperty("midi","auto");break;
                case 1:e->setProperty("input","jack:0");break;
                case 2:e->setProperty("out","1");break;
                case 3:e->setProperty("amount",1.1);break;
                case 4:root->setProperty("listen","n2");break;
                case 5:p["nodes"][0]["p"].getDynamicObject()->setProperty("original",true);break;
                case 6:p["nodes"][0]["p"].getDynamicObject()->setProperty("note",106);break;
                case 7:p["nodes"][0]["p"].getDynamicObject()->setProperty("mode",9);break;
                case 8:p["nodes"][0]["p"].getDynamicObject()->setProperty("freeze",true);break;
                case 9:p["nodes"][0]["p"].getDynamicObject()->getProperty("extras").getArray()->set(0,.93);break;
                case 10:p["nodes"][0]["p"].getDynamicObject()->getProperty("v").getArray()->set(2,1.25);break;
                case 11:p["nodes"][0]["p"].getDynamicObject()->setProperty("note",54.5);break;
                case 12:p["nodes"][1]["p"].getDynamicObject()->setProperty("note",47.5);break;
                case 13:e->setProperty("from","n1");e->setProperty("to","n2");break;
                case 14:e->setProperty("from","n3");break;
            }
            expectPanel(!selector.compile(p,plan),"unsafe panel selection");
        }
        for(int rate:{48000,44100,96000})for(bool linked:{false,true})
            errors+=runPanel(*player,selector,presets,k,linked,rate);
    }
    return !!errors;
}
