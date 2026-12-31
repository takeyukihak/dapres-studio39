// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <memory>
#include <thread>
#include <vector>

namespace {
std::atomic<unsigned> stage{0};
void gate(const std::atomic<bool>& quit){
    const auto next=stage.load();
    if(next!=1&&next!=3)return;
    stage.store(next+1);
    while(!quit&&stage==next+1)std::this_thread::sleep_for(std::chrono::microseconds(100));
}
bool reached(unsigned n){
    for(int k=0;k<5000&&stage!=n;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
    return stage==n;
}
}
#define RACK_WORKER_TEST gate
#define RACK_WAITING_EXPORT() do { if(stage==4)stage=5; } while(false)
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST
#undef RACK_WAITING_EXPORT

// Let the first expired request alone engage selective processing.
// The host then changes Listen back to n3 at the export boundary.
// Its last live inputs are still inside the latency line at that point.
static int compare(const char* resources,bool switchListen,bool priorBounce){
    constexpr int rate=48000,block=192,ms=48,stall=80*ms,tail=160*ms;
    const int begin=priorBounce?16*ms:0;
    const int boundary=begin+stall;
    int latency=0,prefix=0,after=0,first=-1,audible=0;
    std::vector<float> ref;
    for(int live=0;live<2;++live){
        stage=0;
        auto s=std::make_unique<rack::Stream>(resources,rack::Ensemble::Scheduling::serial);
        const auto stock=s->patch();
        auto rings=stock;
        const auto at=rings.find("\"listen\":\"n3\"");
        if(at==rings.npos)return 2;
        rings[at+11]='2';
        const auto delay=s->prepare(rate,block,true);
        if(live&&delay!=latency)return 3;
        latency=delay;
        // Deliberately use the general graph for both passes.
        s->apply(stock,stock,true,{},true,nullptr);
        if(!s->status().empty())return 4;
        for(int i=0;i<boundary+delay+tail;++i){
            if(i==begin){
                if(priorBounce)s->finishOfflineBlock();
                if(live){
                    stage=1;s->snapshot();
                    if(!reached(2))return 5;
                }
            }
            if(i==begin+ms&&switchListen)s->apply(rings,rings,false);
            if(i==boundary){
                if(live){
                    if(stage!=2||!s->misses()||s->status().find("overrun")==std::string::npos)return 6;
                    stage=3;
                    if(!reached(4))return 7;
                }
                if(switchListen)s->apply(stock,stock,false);
            }
            if(i==begin+17)s->event(144,57,97);
            if(i==begin+42*ms)s->event(224,31,70);
            if(i==boundary+20*ms)s->event(128,57,0);
            float l,r;s->sample(l,r,110,true,!live||i<begin||i>=boundary);
            if(!std::isfinite(l+r))return 8;
            if(i<boundary)continue;
            if(!live){ref.push_back(l);ref.push_back(r);continue;}
            const int j=i-boundary;
            const bool differs=ref[2*j]!=l||ref[2*j+1]!=r;
            if(differs&&first<0)first=j;
            if(j<delay)prefix+=differs;
            else{
                after+=differs;
                audible+=ref[2*j]!=0||ref[2*j+1]!=0;
            }
        }
        s->finishOfflineBlock();
        if((live&&stage!=5)||!s->status().empty())return 9;
    }
    std::printf("Listen=%d priorBounce=%d lead=%d prefixDiff=%d afterLeadDiff=%d/%d active=%d first=%d\n",
        int(switchListen),int(priorBounce),latency,prefix,after,tail,audible,first);
    std::fflush(stdout);
    return !audible||prefix||after?10:0;
}
int main(int argc,char** argv){
    if(argc!=2)return 1;
    int rc=compare(argv[1],false,false);
    for(bool previous:{false,true})rc|=compare(argv[1],true,previous);
    return rc;
}
