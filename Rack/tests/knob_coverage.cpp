// SPDX-License-Identifier: AGPL-3.0-only
#include <array>
#include <atomic>
#include <chrono>
#include <thread>
#include <iostream>
#include <vector>
#include <memory>
namespace {
std::atomic<bool> hold{false},parked{false};
void park(const std::atomic<bool>& closing){
    if(!hold)return;
    parked=true;
    while(hold&&!closing)std::this_thread::sleep_for(std::chrono::microseconds(100));
    parked=false;
}
}
#define RACK_WORKER_TEST park
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#include "direct/Select.h"
using namespace std::chrono;
struct Ret {std::vector<float> pcm;std::uint64_t missing=0;};
static bool load(rack::Stream& s,const std::string& raw,const rack::direct::Profile* plan){
    s.apply(raw,raw,true,{},true,plan);
    for(int k=0;k<20000&&!s.version();++k)std::this_thread::sleep_for(milliseconds(1));
    return s.version()&&s.status().empty();
}
int main(int argc,char** argv){
    if(argc!=4)return 2;
    const auto raw=rack::Machine::read(argv[2]);
    auto initial=std::make_unique<rack::Stream>(argv[1]);
    rack::direct::Select select(initial->patch());
    initial.reset();
    auto doc=juce::JSON::parse(juce::String::fromUTF8(raw.c_str()));
    rack::direct::Profile base;
    if(!select.compile(doc,base)||base.network.count!=28)return 3;
    const int rate=std::stoi(argv[3]),frames=rate*2/5,block=127;
    auto render=[&](const std::string& updated,const rack::direct::Profile* profile,bool live)->Ret{
        auto unit=std::make_unique<rack::Stream>(argv[1],live?rack::Ensemble::Scheduling::automatic:rack::Ensemble::Scheduling::serial);
        auto& s=*unit;
        s.prepare(rate,block,true);
        if(!load(s,raw,live?&base:nullptr))throw std::runtime_error("load");
        if(live){
            hold=true;s.snapshot();
            for(int k=0;k<5000&&!parked;++k)std::this_thread::sleep_for(milliseconds(1));
            if(!parked){hold=false;throw std::runtime_error("park");}
        }
        Ret result;result.pcm.resize(frames*2);
        for(int i=0;i<frames;++i){
            if(i==rate/10)s.apply(updated,updated,false,{},false,live?profile:nullptr);
            if(i==rate/5)s.apply(raw,raw,false,{},false,live?&base:nullptr);
            if(i==rate/20)s.event(144,60,90);
            if(i==rate/4)s.event(128,60,0);
            s.sample(result.pcm[2*i],result.pcm[2*i+1],110,true,!live);
        }
        if(!live)s.finishOfflineBlock();
        result.missing=s.missingFrames();
        hold=false;
        return result;
    };
    const auto unchanged=render(raw,nullptr,false);
    if(unchanged.missing)return 4;
    // Keep these in DSP slot order, independent of the rows in the patch.
    // A fixed output or an idle gate may be unchanged for the entire test.
    constexpr std::array<const char*,29> ids{
        "plaits","braids","elements","clouds","beads","inflection","warps","peaks",
        "grids","branches","edges","stages","frames","streams","yarns","tides","tides2",
        "rings","marbles","blades","ripples","shelves","blinds","shades","veils",
        "kinks","links","ears","volts"};
    int failure=0;
    for(std::size_t slot=0;slot<ids.size();++slot){
        const auto id=ids[slot];
        auto updated=doc.clone();
        auto expected=base.network.dial;
        int matches=0;
        for(auto& node:*updated["nodes"].getArray()){
            auto p=node["p"];
            if(p["id"].toString()!=id)continue;
            ++matches;
            auto* v=p["v"].getArray();
            for(int i=0;i<5;++i){
                expected[slot][i]=0.13+0.16*i;
                v->set(i,expected[slot][i]);
            }
        }
        rack::direct::Profile plan;
        if(matches!=1||expected==base.network.dial||!select.compile(updated,plan)||
           plan.network.count!=28||plan.network.keys!=base.network.keys||
           plan.network.order!=base.network.order||plan.network.multiMidi!=base.network.multiMidi||
           plan.network.dial!=expected){
            std::cout<<id<<" incorrect control mapping, slot="<<slot<<" matches="<<matches<<std::endl;
            ++failure;continue;
        }
        auto changed=juce::JSON::toString(updated,true,17).toStdString();
        auto reference=render(changed,nullptr,false);
        auto actual=render(changed,&plan,true);
        unsigned diff=0,first=frames,impact=0;double energy=0;
        for(int i=0;i<frames;++i){
            if(reference.pcm[2*i]!=actual.pcm[2*i]||reference.pcm[2*i+1]!=actual.pcm[2*i+1]){++diff;first=std::min(first,unsigned(i));}
            if(unchanged.pcm[2*i]!=reference.pcm[2*i]||unchanged.pcm[2*i+1]!=reference.pcm[2*i+1])++impact;
            energy+=reference.pcm[2*i]*reference.pcm[2*i]+reference.pcm[2*i+1]*reference.pcm[2*i+1];
        }
        std::cout<<id<<" rate="<<rate<<" frames="<<frames<<" diff="<<diff<<" first="<<first<<" missing="<<actual.missing<<" impact="<<impact<<" energy="<<energy<<std::endl;
        failure+=bool(diff||reference.missing||actual.missing||!(energy>0.));
    }
    return failure?1:0;
}
