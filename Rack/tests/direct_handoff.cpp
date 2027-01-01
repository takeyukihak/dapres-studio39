// SPDX-License-Identifier: AGPL-3.0-only
#include <chrono>
#include <atomic>
#include <vector>
#include <cstdio>
#include <memory>
#include <thread>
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
static void render(rack::Stream& s,int i,float* frame,bool offline){
    switch(i%7001){
        case 23:s.event(144,61,90);break;
        case 2803:s.event(224,11,67);break;
        case 4412:s.event(128,61,0);break;
    }
    s.sample(frame[0],frame[1],110,true,offline);
}
static int compare(const char* resources,int stall,int block,int wait,bool listen=false){
    int earlier=0,late=0,active=0,lead=0,reported=0,after=0;
    const int prefix=stall*48,tail=160*48;
    std::vector<float> expected;
    for(int pass=0;pass<2;++pass){
        auto s=std::make_unique<rack::Stream>(resources);
        auto stock=s->patch(), edit=stock;
        auto found=edit.find("\"listen\":\"n3\"");
        if(found==edit.npos)return 9;
        edit[found+11]='2';
        auto latency=s->prepare(48000,block,true);
        if(pass&&lead!=latency)return 10;
        lead=latency;
        std::vector<float> audio(2*(lead+prefix+tail));
        if(pass){
            hold=true;s->snapshot();
            for(int i=0;i<5000&&!parked;++i)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            if(!parked)return 11;
        }
        rack::direct::Profile rings;
        rings.listen=1;
        for(int i=0;i<prefix;++i){
            if(listen&&i==48*100)s->apply(edit,edit,false,{},false,&rings);
            render(*s,i,audio.data()+2*i,!pass);
        }
        if(pass&&!parked)return 12;
        // Omitting the profile forces the general processor to take over.
        // In the Listen case its Clouds buffer must still be current.
        const auto& destination=listen?stock:edit;
        s->apply(destination,destination,false);
        for(int i=prefix;i<prefix+wait*48;++i)render(*s,i,audio.data()+2*i,!pass);
        hold=false;
        // A forced drain isolates lost DSP history from deadline misses.
        s->finishOfflineBlock();
        reported=s->misses();s->status();
        for(int i=prefix+wait*48;i<lead+prefix+tail;++i)render(*s,i,audio.data()+2*i,true);
        s->finishOfflineBlock();
        after=s->misses();
        if(!pass){expected=std::move(audio);if(!s->status().empty())return 13;continue;}
        for(int i=0;i<lead+prefix+tail;++i){
            const int q=2*i;
            bool diff=audio[q]!=expected[q]||audio[q+1]!=expected[q+1];
            if(i<lead+prefix)earlier+=diff;
            else{late+=diff;active+=expected[q]!=0||expected[q+1]!=0;}
        }
    }
    std::printf("parked=%d waitAfterEdit=%d block=%d latency=%d reported=%d new=%d prefixDiff=%d postEditDiff=%d/%d active=%d\n",stall,wait,block,lead,reported,after,earlier,late,tail,active);std::fflush(stdout);
    return !active||late||earlier||after;
}
int main(int argc,char** argv){
    if(argc!=2)return 2;
    int rc=0;
    std::printf("Request=%zu Requests=%zu\n",sizeof(rack::Request),sizeof(rack::Requests));
    for(int ms:{220,478,560})rc|=compare(argv[1],ms,192,0);
    rc|=compare(argv[1],560,8192,0);
    rc|=compare(argv[1],560,192,12);
    rc|=compare(argv[1],560,8192,128);
    rc|=compare(argv[1],320,192,0,true);
    // The edit may push the queue past the old cutoff even when the
    // preceding performance alone would have fit below it.
    constexpr int full=rack::Requests::protectedLimit;
    constexpr int edge=full-rack::Requests::reserve;
    rc|=compare(argv[1],edge+1-12,192,12);
    rc|=compare(argv[1],full,192,0,true);
    // MIDI notes, bends, a Listen edit and return to the full graph.
    rc|=compare(argv[1],1025,192,0);
    rc|=compare(argv[1],1664,192,12,true);
    rc|=compare(argv[1],2048,8192,128,true);
    return rc;
}
