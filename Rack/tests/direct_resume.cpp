// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <cmath>
#include <functional>
#include <stdexcept>
#include <utility>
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
static thread_local int restorePoint=0;
static thread_local std::function<void()> onEdge;
static void injectRestore(int point){
    if(onEdge&&restorePoint==point){
        auto fn=std::move(onEdge);
        onEdge={};
        std::thread editor(std::move(fn));
        editor.join();
    }
}
#define RACK_RESTORE_EDGE injectRestore
#define RACK_WORKER_TEST gate
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST
#undef RACK_RESTORE_EDGE

// No wall-clock deadlines. Freeze the worker at a known depth, play
// the live prefix, then force a full drain before examining its history.
static int verify(const char* path,int threshold,int modeType=-1){
    constexpr int rate=48000,block=192,tail=96*48;
    auto make=[&]{return std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);};
    auto step=[&](rack::Stream& s,int i,float& l,float& r,bool offline){
        if(i==0&&modeType>=0)s.event(144,55,103);
        if(i%48==3&&modeType==1)s.event(224,(i/48)%128,50+(i/48)%28);
        const float tempo=modeType==2?100.f+float(i/48)*.015625f:110.f;
        s.sample(l,r,tempo,true,offline);
    };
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
    for(int i=0;i<length;++i)step(*ref,i,expected[2*i],expected[2*i+1],true);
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
            float l,r;step(*s,i,l,r,i>=prefix);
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
        failed+=liveDiff||bounceDiff||!active||s->misses()||!s->status().empty();
    }
    return failed?10:0;
}
// Fill the ordinary history with an unsupported patch, then return to
// a directly rendered one on either side of a live admission attempt.
// The reference uses the same restore before the eligibility check or
// immediately after the rejected interval. Compare delayed audio through
// the switch to independent offline rendering.
struct Capture{
    std::vector<float> samples;
    unsigned parkedMisses=0,tailMisses=0;
    int offset=0,cut=0;
};
static Capture atLimit(const char* path,int depth,int edge,bool overlap){
    constexpr int step=48;
    auto s=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
    const auto patch=s->patch();
    const auto command=patch.substr(0,patch.size()-1)+",\"actions\":[]}";
    const int lead=s->prepare(48000,192,true);
    s->apply(command,patch,true,{},true,nullptr);
    if(!s->status().empty())throw std::runtime_error("Initial patch");
    const int start=depth*step,release=start+12*step;
    Capture result;
    result.offset=start+lead;result.cut=release+lead;
    const int length=result.cut+192*step;
    result.samples.resize(2*length);
    int resets=0;
    auto restore=[&]{
        rack::direct::Profile plan;
        s->apply(patch,patch,true,{},false,&plan);
        ++resets;
    };
    hold=true;s->snapshot();
    for(int k=0;k<5000&&!parked;k++)std::this_thread::sleep_for(std::chrono::milliseconds(1));
    if(!parked){hold=false;throw std::runtime_error("Worker did not pause");}
    for(int i=0;i<length;++i){
        if(i==start+step-1){
            if(overlap){restorePoint=edge;onEdge=restore;}
            else if(edge==0)restore();
        }
        if(!overlap&&edge==1&&i==start+step)restore();
        if(i==release){
            const bool paused=parked;
            hold=false;
            if(!paused||resets!=1||onEdge)throw std::runtime_error("Restore injection");
            s->finishOfflineBlock();
            result.parkedMisses=s->misses();
            if(!result.parkedMisses||s->status().find("Audio overrun.")!=0||!s->status().empty())
                throw std::runtime_error("Unexpected status while stopped");
        }
        auto* out=result.samples.data()+2*i;
        s->sample(out[0],out[1],110.f,i>=start,i>=release);
        if(!std::isfinite(out[0])||!std::isfinite(out[1])){
            hold=false;throw std::runtime_error("Nonfinite sample");
        }
    }
    s->finishOfflineBlock();
    result.tailMisses=s->misses();
    if(result.tailMisses&&s->status().find("Audio overrun.")!=0)
        throw std::runtime_error("Unexpected tail status");
    if(!s->status().empty())throw std::runtime_error("Worker error");
    return result;
}
static int compareLimit(const char* path,int depth,int edge){
    auto a=atLimit(path,depth,edge,false);
    auto b=atLimit(path,depth,edge,true);
    if(a.samples.size()!=b.samples.size()||a.cut!=b.cut)return 12;
    int different=0,earlier=0,active=0,shifted=0;
    for(int i=0;i<int(a.samples.size()/2);++i){
        const auto* x=&a.samples[2*i];const auto* y=&b.samples[2*i];
        const bool change=std::memcmp(x,y,sizeof(float)*2)!=0;
        if(i<a.cut){earlier+=change;continue;}
        active+=x[0]||x[1];
        different+=change;
        shifted+=change&&!std::memcmp(x-96,y,sizeof(float)*2);
    }
    std::printf("depth=%d edge=%d pauses=%u/%u residual=%u/%u prefix=%d active=%d differences=%d delayed=%d\n",
        depth,edge,a.parkedMisses,b.parkedMisses,a.tailMisses,b.tailMisses,earlier,active,different,shifted);
    // Edge 1 deliberately rejects one ordinary request on both sides.
    return earlier||!active||different||a.parkedMisses!=b.parkedMisses||
           a.tailMisses!=b.tailMisses||a.tailMisses>unsigned(edge);
}
static int restoreAtLimit(const char* path){
    try{
        const int cap=rack::Requests::capacity;
        int failed=compareLimit(path,cap-1,0);
        failed+=compareLimit(path,cap,0);
        failed+=compareLimit(path,cap,1);
        return failed?11:0;
    }catch(const std::exception& e){
        hold=false;std::fprintf(stderr,"%s\n",e.what());return 13;
    }
}

int main(int argc,char** argv){
    if(argc!=2)return 2;
    if(int result=restoreAtLimit(argv[1]))return result;
    // Check the ordinary queue and both sides of the old direct cutoff.
    for(const auto size:{rack::Requests::capacity,rack::Requests::protectedLimit}){
        if(int result=verify(argv[1],size-rack::Requests::reserve))return result;
    }
    // Crossing the full packet count by a single tick used to shift
    // every sample of the subsequent bounce by one millisecond.
    for(int threshold:{1024,1025,1164}){
        if(int result=verify(argv[1],threshold))return result;
    }
    // The host can move a control or tempo at every interval.
    for(int type:{0,1,2}){
        std::printf("series=%s\n",type==1?"bend":type==2?"tempo":"held");
        if(int result=verify(argv[1],1024,type))return result;
    }
    return 0;
}
