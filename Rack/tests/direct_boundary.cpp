// SPDX-License-Identifier: AGPL-3.0-only
#include <iostream>
#include <thread>
#include <chrono>
#include <atomic>
#include <vector>
#include <cstring>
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

static void play(rack::Stream& s,int i,bool offline,float* x){
    if(i%4011==83)s.event(144,62,100);
    if(i%4011==339)s.event(224,0,69);
    if(i%4011==1109)s.event(176,64,127);
    if(i%4011==2109)s.event(128,62,0);
    if(i%4011==2309)s.event(176,64,0);
    s.sample(x[0],x[1],110.f,true,offline);
}
using Audio=std::vector<float>;
static int compare(const char* label,const Audio& a,const Audio& b,int begin,int end){
    int active=0,diff=0,first=-1,zero=0;
    for(int i=begin;i<end;++i){
        if(b[2*i]||b[2*i+1])++active;
        if(a[2*i]!=b[2*i]||a[2*i+1]!=b[2*i+1]){
            if(!diff)first=i-begin;
            ++diff;
            if(!a[2*i]&&!a[2*i+1])++zero;
        }
    }
    std::cout<<label<<" frames="<<end-begin<<" active="<<active<<" differences="<<diff
             <<" silent="<<zero<<" first="<<first<<std::endl;
    return !active||diff?1:0;
}
static void pause(rack::Stream& s){
    hold=true;s.snapshot();
    for(int k=0;k<4000&&!parked;k++)std::this_thread::sleep_for(std::chrono::milliseconds(1));
    if(!parked)throw std::runtime_error("worker did not park");
}
int main(int argc,char**argv){
    if(argc!=2)return 2;
    using Stream=rack::Stream;
    auto ref=std::make_unique<Stream>(argv[1],rack::Ensemble::Scheduling::serial);
    const auto patch=ref->patch();
    const auto strike=patch.substr(0,patch.size()-1)+",\"actions\":[{\"strike\":\"n2\"}]}";
    auto running=patch;
    const auto run=running.find("\"running\":false");
    if(run==running.npos)return 3;
    running.replace(run,15,"\"running\":true");
    const int rate=48000,block=192,live=560*48,preview=160*48;
    const int lead=ref->prepare(rate,block,true);
    // No direct profile on the reference. Only the serial graph supplies audio.
    ref->apply(patch,patch,true,{},true,nullptr);
    Audio expected(2*(live+lead+preview));
    for(int i=0;i<live+lead+preview;i++)play(*ref,i,true,&expected[2*i]);
    ref->finishOfflineBlock();
    if(!ref->status().empty())return 4;
    ref.reset();
    int errors=0;
    {
        auto s=std::make_unique<Stream>(argv[1]);
        if(s->prepare(rate,block,true)!=lead)return 5;
        Audio audio(2*(live+lead+preview));
        pause(*s);
        for(int i=0;i<live;++i)play(*s,i,false,&audio[2*i]);
        if(!parked)return 6;
        hold=false;
        // Every sample of this bounce prefix was already played into
        // the delay line before the host switched to offline rendering.
        for(int i=live;i<live+lead+preview;++i)play(*s,i,true,&audio[2*i]);
        s->finishOfflineBlock();
        errors+=compare("live before switch",audio,expected,0,live);
        errors+=compare("live to bounce prefix",audio,expected,live,live+lead);
        errors+=compare("bounce continuation",audio,expected,live+lead,live+lead+preview);
    }
    for(int mode=0;mode<3;++mode){
        auto s=std::make_unique<Stream>(argv[1]);
        if(s->prepare(rate,block,true)!=lead)return 7;
        if(mode==1)s->apply(strike,patch,false,{},false,nullptr);
        if(mode==2)s->apply(running,running,false,{},false,nullptr);
        float x[2]{};
        for(int i=0;i<preview;++i)play(*s,i,true,x);
        s->finishOfflineBlock();
        if(!s->status().empty())return 8;
        rack::direct::Profile profile;
        s->apply(patch,patch,true,{},true,&profile);
        if(s->prepare(rate,block,true)!=lead||!s->status().empty())return 9;
        Audio audio(preview*2);
        pause(*s);
        for(int i=0;i<preview;++i)play(*s,i,false,&audio[2*i]);
        if(!parked)return 10;
        hold=false;
        s->finishOfflineBlock();
        errors+=compare(mode==0?"ordinary restore":mode==1?"restore after Strike":"restore after Run",
                        audio,expected,0,preview);
    }
    return errors?11:0;
}
