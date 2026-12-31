// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <cstdio>
#include <memory>
#include <thread>
#include <vector>
static std::atomic<bool> hold{false},parked{false};
static void gate(const std::atomic<bool>& quit){
    if(!hold.load())return;
    parked=true;
    while(hold&&!quit)std::this_thread::sleep_for(std::chrono::microseconds(100));
    parked=false;
}
#define RACK_WORKER_TEST gate
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST

// No wall-clock deadlines. Freeze the worker at a known depth, play
// the live prefix, then force a full drain before examining its history.
int main(int argc,char** argv){
    if(argc!=2)return 2;
    constexpr int rate=48000,block=192,tail=96*48;
    const int threshold=rack::Requests::capacity-rack::Requests::reserve;
    auto make=[&]{return std::make_unique<rack::Stream>(argv[1],rack::Ensemble::Scheduling::serial);};
    auto ref=make();
    const auto patch=ref->patch();
    auto run=patch;
    auto where=run.find("\"running\":false");
    if(where==run.npos)return 3;
    run.replace(where,15,"\"running\":true");
    const int latency=ref->prepare(rate,block,true);
    ref->apply(patch,patch,true,{},true,nullptr);
    const int length=(threshold+1)*48+latency+tail;
    std::vector<float> expected(length*2);
    for(int i=0;i<length;++i)ref->sample(expected[2*i],expected[2*i+1],110.f,true,true);
    ref->finishOfflineBlock();
    if(!ref->status().empty())return 4;
    ref.reset();
    int failed=0;
    for(int mode:{0,1,2}){
        auto s=make();
        if(s->prepare(rate,block,true)!=latency)return 5;
        if(mode){
            s->apply(run,run,false);
            for(int k=0;k<960;k++){
                float l,r;s->sample(l,r,110.f,true,true);
            }
            s->finishOfflineBlock();
            if(!s->status().empty())return 6;
        }
        rack::direct::Profile profile;
        s->apply(patch,patch,true,{},true,&profile);
        if(s->prepare(rate,block,true)!=latency||!s->status().empty())return 7;
        hold=true;s->snapshot();
        for(int k=0;!parked&&k<4000;k++)std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(!parked)return 8;
        const int prefix=(threshold+(mode!=1))*48;
        int liveDiff=0,bounceDiff=0,shifted=0,active=0;
        for(int i=0;i<prefix+latency+tail;++i){
            if(i==prefix){
                if(!parked)return 9;
                hold=false;
                s->finishOfflineBlock();
                s->status();
            }
            float l,r;s->sample(l,r,110.f,true,i>=prefix);
            bool diff=expected[2*i]!=l||expected[2*i+1]!=r;
            if(i<prefix+latency)liveDiff+=diff;
            else{
                active+=expected[2*i]!=0||expected[2*i+1]!=0;
                bounceDiff+=diff;
                shifted+=diff&&expected[2*(i-48)]==l&&expected[2*(i-48)+1]==r;
            }
        }
        s->finishOfflineBlock();
        std::printf("restore=%d stalledMs=%d liveDiff=%d bounceDiff=%d/%d shifted48=%d active=%d newMisses=%u\n",
            int(mode!=0),prefix/48,liveDiff,bounceDiff,tail,shifted,active,s->misses());
        failed+=liveDiff||bounceDiff||!active||!s->status().empty();
    }
    return failed?10:0;
}
