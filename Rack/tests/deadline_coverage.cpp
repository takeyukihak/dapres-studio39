// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <thread>
#include <vector>
#include <iostream>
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
static bool loaded(rack::Stream& stream,const std::string& patch,const rack::direct::Profile* plan){
    stream.apply(patch,patch,true,{},true,plan);
    for(int k=0;k<20000&&!stream.version();++k)std::this_thread::sleep_for(milliseconds(1));
    return stream.version()&&stream.status().empty();
}
static std::vector<float> render(rack::Stream& stream,int frames,int block,bool bounce){
    std::vector<float> pcm(2*frames);
    for(int i=0;i<frames;i+=block){
        auto count=std::min(block,frames-i);
        for(int j=i;j<i+count;j++)stream.sample(pcm[2*j],pcm[2*j+1],110,true,bounce);
        if(bounce)stream.finishOfflineBlock();
    }
    return pcm;
}
static int test(const char* root,int rate,int block,const char* file){
    auto owner=std::make_unique<rack::Stream>(root,rack::Ensemble::Scheduling::serial);
    auto& serial=*owner;
    const auto initial=serial.patch();
    const auto patch=file?rack::Machine::read(file):initial;
    const auto delay=serial.prepare(rate,block,true);
    if(!loaded(serial,patch,nullptr))return 10;
    const int frames=rate/5;
    const auto expected=render(serial,frames,block,true);
    if(serial.missingFrames()||serial.misses())return 11;
    double energy=0;
    for(float x:expected)energy+=x*x;
    if(!(energy>0))return 12;
    owner.reset();
    rack::direct::Select select(initial);rack::direct::Profile plan;
    if(!select.compile(juce::JSON::parse(juce::String::fromUTF8(patch.c_str())),plan))return 13;
    for(bool covered:{true,false}){
        auto unit=std::make_unique<rack::Stream>(root);
        auto& stream=*unit;
        if(stream.prepare(rate,block,true)!=delay||!loaded(stream,patch,covered?&plan:nullptr))return 14;
        // Deliberately starve the graph before the first input. No
        // wall-clock threshold determines whether the audio has data.
        hold=true;stream.snapshot();
        for(int k=0;k<5000&&!parked;++k)std::this_thread::sleep_for(milliseconds(1));
        if(!parked){hold=false;return 15;}
        auto pcm=render(stream,frames,block,false);
        const auto missing=stream.missingFrames();
        const auto background=stream.misses();
        hold=false;
        bool matched=pcm==expected;
        bool silent=true;for(float x:pcm)silent&=x==0;
        std::cout<<(file?"wide":"starter")<<" "<<rate<<"/"<<block<<" covered="<<covered<<" frames="<<frames
                 <<" background_misses="<<background<<" missing_output_frames="<<missing
                 <<" matched="<<matched<<" silent="<<silent<<std::endl;
        if(!background)return 16;
        if(covered?(!matched||silent||missing!=0):(matched||!silent||missing!=unsigned(frames-delay)))return 17;
        // Transport reset retires the previous timeline and the counter.
        stream.reset();
        if(stream.missingFrames()!=0)return 18;
    }
    return 0;
}
int main(int argc,char** argv){
    if(argc!=2&&argc!=3)return 2;
    for(auto c:{std::pair{44100,256},std::pair{48000,127},std::pair{96000,1024}}){
        int rc=test(argv[1],c.first,c.second,nullptr);if(rc)return rc;
        if(argc==3){rc=test(argv[1],c.first,c.second,argv[2]);if(rc)return rc;}
    }
}
