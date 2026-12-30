// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <thread>
#include <chrono>
namespace {
std::atomic<bool> hold{false},waiting{false};
void workerGate(const std::atomic<bool>& exiting){
    if(!hold)return;
    waiting=true;
    while(hold&&!exiting)std::this_thread::sleep_for(std::chrono::microseconds(100));
    waiting=false;
}
}
#define RACK_WORKER_TEST workerGate
#include "Stream.h"
#undef RACK_WORKER_TEST
#include <iostream>
#include <vector>
// Pause the worker, never the host. This reproduces a specific queue
// depth independently of timer jitter or the number of available cores.
static int interruption(const char* path,bool overflow){
    auto live=std::make_unique<rack::Stream>(path);
    // 192 gives an integral number of internal 48-frame intervals.
    int delay=live->prepare(48000,192);
    if(delay%48)return 20;
    hold=true;live->snapshot();
    for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
    if(!waiting){hold=false;return 21;}
    int missed=overflow?300:85;
    const int end=delay+missed*48;
    for(int k=0;k<end;k++){
        if(k==240)live->event(144,52,115);
        float l,r;live->sample(l,r,110,true,false);
    }
    hold=false;
    if(!overflow&&live->misses()!=unsigned(missed))return 22;
    if(overflow&&live->misses()<=unsigned(missed))return 23;
    auto ref=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
    if(delay!=ref->prepare(48000,192))return 20;
    double energy=0;
    for(int k=0;k<end+4800;k++){
        if(k==240)ref->event(144,52,115);
        float l,r,a,b;
        ref->sample(a,b,110,true,true);
        if(k<end)continue;
        live->sample(l,r,110,true,true);
        if(!std::isfinite(l+r))return 24;
        if(!overflow&&(l!=a||r!=b))return 25;
        energy+=l*l+r*r;
    }
    live->finishOfflineBlock();
    if(!overflow&&(live->misses()!=unsigned(missed)||energy<.0001))return 26;
    std::cout<<(overflow?"Input overflow: bounce completed":"85 ms interruption: 4800 recovered stereo frames matched")<<std::endl;
    return 0;
}
int main(int argc,char** argv){
 if(argc<2)return 2;
 if(int e=interruption(argv[1],false))return e;
 if(int e=interruption(argv[1],true))return e;
 // Replay a transient miss followed by a sustained stall. A drop
 // decision may never consume a future or offline request.
 rack::Recovery recovery;
 for(int t=0;t<136;t+=8)if(recovery.skip(t,135,204-t,false))return 8;
 if(recovery.skip(136,135,230,false))return 9;
 for(int t=137;t<=217;t+=8){
    if(recovery.skip(t,t+60,180,false)!=(t>=201))return 10;
 }
 if(recovery.skip(218,217,252,false)||!recovery.skip(219,270,220,false)||
    !recovery.skip(270,270,0,false)||recovery.skip(271,270,255,false)||
    recovery.skip(272,800,255,true))return 11;
 auto s=std::make_unique<rack::Stream>(argv[1]);
 auto p=s->patch();if(p.empty()){std::cerr<<s->status()<<"\n";return 3;}
 int i=0;
 for(int rate:{44100,48000,96000}){
    int latency=s->prepare(rate,127);
    std::vector<float> comparison;
    for(int j=0;j<2;j++){
       s->reset();s->apply(p,p,true);
       double energy=0;
       for(int k=0;k<rate*2;k++){
          float l=0,r=0;
          if(k==rate/2)s->event(144,52,124);
          if(k==rate)s->event(128,52,0);
          if(j&&k%(rate/20)==0)s->snapshot();
          s->sample(l,r,115,true,true);
          if(!std::isfinite(l+r)||(k<latency&&(l||r)))return 4;
          if(j==0){comparison.push_back(l);comparison.push_back(r);}
          else if(l!=comparison[k*2]||r!=comparison[k*2+1])i++;
          energy+=l*l+r*r;
       }
       if(energy<.001){std::cerr<<s->status()<<" missing audio\n";return 6;}
       std::cout<<rate<<"Hz, "<<latency<<" samples latency, energy "<<energy<<", "<<i<<" differences, "<<s->status()<<"\n";
    }
 }
 return i?5:0;
}
