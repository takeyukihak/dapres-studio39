// SPDX-License-Identifier: AGPL-3.0-only
#include <chrono>
#include <thread>
#include <ctime>
#include <iostream>
#include <memory>
#include <vector>
#include <cmath>
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#include "direct/Select.h"
using namespace std::chrono;
static long long cpu(){
    timespec t{};if(clock_gettime(CLOCK_THREAD_CPUTIME_ID,&t))throw std::runtime_error("clock");
    return 1000000000LL*t.tv_sec+t.tv_nsec;
}
struct Result {
    std::vector<float> pcm;unsigned cpuLate=0,wallLate=0,misses=0;
    std::uint64_t missing=0;double elapsed=0,energy=0;long long peakCpu=0,peakWall=0;
    bool failed=false;
};
int main(int argc,char** argv){
    if(argc!=5)return 2;
    const auto raw=rack::Machine::read(argv[2]);const int rate=std::stoi(argv[3]),block=std::stoi(argv[4]);
    if(rate!=48000 || block!=1024)return 2;
    const int frames=rate*12;
    auto probe=std::make_unique<rack::Stream>(argv[1]);
    rack::direct::Select select(probe->patch());probe.reset();
    const auto doc=juce::JSON::parse(juce::String::fromUTF8(raw.c_str()));
    auto changed=doc.clone();
    for(auto& node:*changed["nodes"].getArray()){
        auto* v=node["p"]["v"].getArray();
        if(!v)return 3;
        for(int i=0;i<5;i++)v->set(i,0.13+0.16*i);
    }
    const auto altered=juce::JSON::toString(changed,true,17).toStdString();
    rack::direct::Profile base,other;
    if(!select.compile(doc,base)||!select.compile(changed,other)||
       base.network.count!=28||other.network.count!=28||base.network.dial==other.network.dial)return 4;
    auto run=[&](bool live){
        auto engine=std::make_unique<rack::Stream>(argv[1],live?rack::Ensemble::Scheduling::automatic:rack::Ensemble::Scheduling::serial);
        auto& s=*engine;
        const auto delay=s.prepare(rate,block,true);
        s.apply(raw,raw,true,{},true,live?&base:nullptr);
        if(!s.status().empty()||!s.version())throw std::runtime_error("load");
        Result r;r.pcm.resize(frames*2);
        int changes=0,snaps=0;
        const auto start=steady_clock::now();
        for(int k=0;k<frames;k+=block){
            if(live)std::this_thread::sleep_until(start+nanoseconds(1000000000LL*k/rate));
            if(k>=changes*rate/2){
                const bool edited=changes%2;
                const auto& state=edited?altered:raw;
                s.apply(state,state,false,{},false,live?(edited?&other:&base):nullptr);
                ++changes;
            }
            const auto begin=steady_clock::now();const auto a=cpu();
            const int size=std::min(block,frames-k);
            for(int i=k;i<k+size;i++){
                if(i%rate==11)s.event(144,55,94);
                if(i%rate==rate/4)s.event(128,55,0);
                s.sample(r.pcm[2*i],r.pcm[2*i+1],110,true,!live);
                if(!std::isfinite(r.pcm[2*i]+r.pcm[2*i+1]))r.failed=true;
                r.energy+=r.pcm[2*i]*r.pcm[2*i]+r.pcm[2*i+1]*r.pcm[2*i+1];
            }
            const auto c=cpu()-a;
            const long long w=duration_cast<nanoseconds>(steady_clock::now()-begin).count();
            const long long budget=1000000000LL*size/rate;
            r.cpuLate+=c>budget;r.wallLate+=w>budget;r.peakCpu=std::max(r.peakCpu,c);r.peakWall=std::max(r.peakWall,w);
            if(!live)s.finishOfflineBlock();
            if(live&&k*24>=snaps*rate){
                ++snaps;s.snapshot();r.misses+=s.misses();auto status=s.status();
                if(!status.empty()&&status.find("overrun")==std::string::npos)r.failed=true;
            }
        }
        r.elapsed=duration<double>(steady_clock::now()-start).count();
        r.missing=s.missingFrames();
        r.misses+=s.misses();
        r.failed|=!s.status().empty()||changes!=24||(live&&snaps!=288);
        std::cout<<(live?"live":"serial")<<" rate="<<rate<<" block="<<block<<" delay="<<delay
            <<" edits="<<changes<<" snapshots="<<snaps<<" elapsed="<<r.elapsed<<" energy="<<r.energy
            <<" cpu_late="<<r.cpuLate<<" wall_late="<<r.wallLate<<" peak_cpu_ns="<<r.peakCpu
            <<" peak_wall_ns="<<r.peakWall<<" worker_misses="<<r.misses<<" missing_frames="<<r.missing<<std::endl;
        return r;
    };
    const auto live=run(true),reference=run(false);
    int diff=0,first=-1;
    for(int i=0;i<frames;i++)if(live.pcm[2*i]!=reference.pcm[2*i]||live.pcm[2*i+1]!=reference.pcm[2*i+1]){
        if(!diff)first=i;
        ++diff;
    }
    std::cout<<"differing_frames="<<diff<<"/"<<frames<<" first="<<first<<std::endl;
    return (diff||live.failed||reference.failed||live.missing||reference.missing||live.cpuLate||live.wallLate||live.misses||reference.misses||live.energy<=0)?6:0;
}
