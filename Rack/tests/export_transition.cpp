// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <memory>
#include <thread>
#include <vector>

namespace {
std::atomic<bool> hold{false},parked{false};
void gate(const std::atomic<bool>& quit){
    if(!hold.load())return;
    parked=true;
    while(hold&&!quit)std::this_thread::sleep_for(std::chrono::microseconds(100));
    parked=false;
}
}
#define RACK_WORKER_TEST gate
#define RACK_WAITING_EXPORT() hold.store(false)
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST
#undef RACK_WAITING_EXPORT

// The host switches to offline without draining the queue or calling
// prepare. Release the worker only after the first real blocking read.
static int compare(const char* resources,const std::string& patch,unsigned modules,
                   int pause,int rate,int size){
    const int prefix=pause*rate/1000;
    int delay=0;
    std::vector<float> expected;
    int differing=0,later=0,active=0;
    unsigned missed=0;
    for(int trial=0;trial<2;++trial){
        auto s=std::make_unique<rack::Stream>(resources,trial?
            rack::Ensemble::Scheduling::automatic:rack::Ensemble::Scheduling::serial);
        auto state=patch.empty()?s->patch():patch;
        const int latency=s->prepare(rate,size,true);
        if(trial&&latency!=delay)return 3;
        delay=latency;
        s->apply(state,state,true,{},false,nullptr);
        for(int n=0;n<20000&&!s->version();++n)
            std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(!s->version()||!s->status().empty())return 4;
        const int length=prefix+delay+rate*160/1000;
        if(!trial)expected.resize(2*length);
        else{
            hold=true;s->snapshot();
            for(int i=0;i<10000&&!parked;++i)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            if(!parked)return 5;
        }
        for(int i=0;i<length;++i){
            if(trial&&i==prefix){
                if(!parked)return 6;
                missed=s->misses();
                if(!missed||s->status().find("overrun")==std::string::npos)return 7;
            }
            if(i==37)s->event(144,57,94);
            if(i==prefix/2)s->event(224,31,70);
            if(i==prefix+rate/30)s->event(128,57,0);
            float l,r;
            const bool offline=!trial||i>=prefix;
            s->sample(l,r,110.f,true,offline);
            if(!std::isfinite(l)||!std::isfinite(r))return 8;
            if(!trial){expected[i*2]=l;expected[i*2+1]=r;}
            else if(i>=prefix){
                const bool diff=l!=expected[i*2]||r!=expected[i*2+1];
                differing+=diff;
                if(i>=prefix+delay){
                    later+=diff;
                    active+=expected[i*2]!=0||expected[i*2+1]!=0;
                }
            }
        }
        s->finishOfflineBlock();
        if(hold||!s->status().empty())return 9;
    }
    std::printf("modules=%u rate=%d block=%d heldMs=%d liveLate=%u exportFrames=%d different=%d afterLead=%d/%d referenceActive=%d\n",
        modules,rate,size,pause,missed,delay+rate*160/1000,differing,later,rate*160/1000,active);
    std::fflush(stdout);
    return !active||differing||later;
}
int main(int argc,char**argv){
    if(argc!=3)return 2;
    const auto patch=rack::Machine::read(argv[2]);
    int bad=0;
    for(int ms:{476,477,500})bad|=compare(argv[1],{},3,ms,48000,192);
    for(int rate:{48000,96000})bad|=compare(argv[1],patch,29,477,rate,1024);
    return bad;
}
