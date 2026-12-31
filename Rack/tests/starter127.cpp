// SPDX-License-Identifier: AGPL-3.0-only
// Usage: starter127 <resources>. No timer assumptions inside the trace.
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstring>
#include <iostream>
#include <memory>
#include <thread>
#include <vector>

namespace {
constexpr int disarmed=-1,draining=-2;
std::atomic<int> limit{disarmed},calls{0},paused{disarmed};
std::atomic<bool> drained{false};
void gate(const std::atomic<bool>& closing){
    const int target=limit.load();
    if(target<0||calls.load()<target)return;
    paused=target;
    while(limit.load()==target&&!closing)
        std::this_thread::sleep_for(std::chrono::microseconds(100));
}
void countRender(const char* name){
    if(limit.load()!=disarmed&&!std::strcmp(name,"audioSpan"))++calls;
}
void idle(){
    if(limit.load()==draining)drained=true;
}
template<class Ready> bool awaitWorker(Ready ready){
    for(int i=0;i<5000;++i){
        if(ready())return true;
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    }
    return false;
}
}
#define RACK_WORKER_TEST gate
#define RACK_TIME_SCOPE(section) countRender(#section)
#define RACK_IDLE_CHECK(desired,active,exiting) idle()
#include "Stream.h"
#undef RACK_IDLE_CHECK
#undef RACK_TIME_SCOPE
#undef RACK_WORKER_TEST

namespace {
constexpr int rate=48000,block=127,step=48;
constexpr int deliveries[]={28,6,7,5,7,7,6,10,1};
constexpr int totalBlocks(){
    int sum=0;
    for(int n:deliveries)sum+=n;
    return sum;
}
constexpr int prefix=totalBlocks()*block,live=9*block,tail=75*block;
static_assert(totalBlocks()==77&&prefix/step==203);
void gesture(rack::Stream& s,int frame){
    switch(frame){
        case 11: s.event(144,52,108);break;
        case 129*step+7:  s.event(176,64,127);break;
        case 133*step+14: s.event(128,52,0);break;
        case 139*step+9:  s.event(144,59,97);break;
        case 146*step+4:  s.event(224,0,70);break;
        case 151*step+8:  s.event(128,59,0);break;
        case 155*step+6:  s.event(176,64,0);break;
        case 163*step+10: s.event(144,64,104);break;
        case 163*step+25: s.event(128,64,0);break;
        case 169*step+1:  s.event(144,48,100);break;
        case 229*step+5:  s.event(128,48,0);break;
    }
}
int trace(const char* path,bool midi){
    struct Pair { float l,r; };
    std::vector<Pair> reference(live+tail);
    int delay=0;
    for(int pass=0;pass<2;++pass){
        limit=disarmed;
        auto s=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
        const int latency=s->prepare(rate,block,true);
        if(pass&&latency!=delay)return 11;
        delay=latency;
        // The nine resumed host blocks depend only on the queued prefix.
        if((prefix+live-1-delay)/step>=prefix/step)return 12;
        int frame=0,bad=0,badLive=0,first=-1,active=0,activeLive=0;
        bool finite=true;
        auto host=[&](int blocks,bool offline){
            for(int j=0;j<blocks;++j){
                for(int i=0;i<block;++i,++frame){
                    if(midi)gesture(*s,frame);
                    float l,r;
                    s->sample(l,r,110,true,offline);
                    if(!std::isfinite(l)||!std::isfinite(r))finite=false;
                    if(frame<prefix)continue;
                    const int k=frame-prefix;
                    if(!pass)reference[k]={l,r};
                    else if(l!=reference[k].l||r!=reference[k].r){
                        if(!bad)first=k;
                        ++bad;
                        if(k<live)++badLive;
                    }
                    if(l!=0||r!=0){++active;if(k<live)++activeLive;}
                }
                if(offline)s->finishOfflineBlock();
            }
        };
        if(!pass){
            host(totalBlocks()+(live+tail)/block,true);
            if(!finite||!activeLive||active==activeLive||s->misses()||!s->status().empty())return 13;
            continue;
        }
        // Stop before dispatch, count only actual renders. Discarding
        // expired work cannot consume any of the first 128 slots.
        calls=0;paused=disarmed;drained=false;limit=0;
        s->snapshot();
        int target=0;
        for(int n:deliveries){
            limit=target;
            if(!awaitWorker([&]{return paused.load()==target;}))return 14;
            if(calls.load()!=target)return 15;
            host(n,false);
            target+=16;
        }
        if(frame!=prefix||calls.load()!=128)return 16;
        // At 0/64/96/112/128 ms the expired counts are 44/46/49/59/46
        // on Intel and 47/49/52/62/49 on arm64. Only the last leg falls.
        const unsigned lost=s->misses(),expected=(prefix-delay-1)/step+1;
        limit=draining;
        if(!awaitWorker([]{return drained.load();}))return 17;
        const int renders=calls.load();
        limit=disarmed;
        host(live/block,false);
        const auto afterLive=s->misses();
        host(tail/block,true);
        const auto afterTail=s->misses();
        const auto status=s->status();
        std::cout<<"Starter 48 kHz / 127, MIDI "<<midi
                 <<", missed "<<lost<<"/"<<expected<<", prefix renders "<<renders
                 <<"/"<<prefix/step<<", additional misses "<<afterTail-lost
                 <<", live differences "<<badLive<<"/"<<live
                 <<", tail differences "<<bad-badLive<<"/"<<tail
                 <<", first offset "<<first<<", active "<<active<<std::endl;
        if(!finite||lost!=expected||afterLive!=lost||afterTail!=lost||
           status.find("overrun")==std::string::npos)return 18;
        if(bad||!activeLive||active==activeLive)return 19;
    }
    return 0;
}
}
int main(int argc,char** argv){
    if(argc!=2)return 2;
    const int base=trace(argv[1],false);
    if(base&&base!=19)return base;
    const int notes=trace(argv[1],true);
    return notes?notes:base;
}
