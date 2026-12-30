// SPDX-License-Identifier: AGPL-3.0-only
#include "Stream.h"
#include <iostream>
#include <thread>
#include <chrono>
#include <cmath>
#include <vector>
#if defined(__APPLE__)
#include <mach/mach_time.h>
#endif
using namespace std::chrono;
int main(int argc,char** argv){
    if(argc<3)return 2;
    const int block=std::stoi(argv[2]),rate=argc>4?std::stoi(argv[4]):48000;
    if(block<=0||block>8192||rate<8000||rate>192000)return 2;
    auto open=[&]{return std::make_unique<rack::Stream>(argv[1]);};
    auto u=open();
    std::string patch=argc>3?rack::Machine::read(argv[3]):u->patch();
    const bool gestures=argc>5&&std::string(argv[5])=="gestures";
    auto alternate=patch;
    if(gestures){
        const auto pos=alternate.find("\"hardware\"");
        if(pos==std::string::npos)return 2;
        alternate.replace(pos,10,"\"imprint\"");
    }
    auto events=[&](rack::Stream& engine,int frame){
        if(!gestures)return;
        switch(frame%rate){
          case 11:engine.event(144,54,92);break;
          case 800:engine.event(224,0,70);break;
          case 4000:engine.event(176,64,127);break;
          case 13000:engine.event(128,54,0);break;
          case 16000:engine.event(176,64,0);break;
        }
    };
    auto load=[&](rack::Stream& stream){
        const int delay=stream.prepare(rate,block);
        stream.apply(patch,patch,true);
        for(int k=0;k<5000&&!stream.version();++k)std::this_thread::sleep_for(milliseconds(1));
        if(!stream.version()||!stream.status().empty())throw std::runtime_error("Cannot prepare test patch");
        return delay;
    };
    const int delay=load(*u),frames=rate*12;
    std::vector<float> audio(frames*2);
    #if defined(__APPLE__)
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE,0);
    mach_timebase_info_data_t info{};
    mach_timebase_info(&info);
    auto origin=mach_absolute_time();
    #endif
    auto start=steady_clock::now();
    int active=0,rails=0,swaps=0,snaps=0,late=0,cold=0,warm=0;
    double energy=0,post=0;int blocks=0,audible=0;
    unsigned misses=0;
    long long worst=0;
    for(int k=0;k<frames;k+=block){
        auto base=start+nanoseconds((long long)k*1000000000/rate);
        #if defined(__APPLE__)
        mach_wait_until(origin+(uint64_t)k*1000000000/rate*info.denom/info.numer);
        #else
        std::this_thread::sleep_until(base);
        #endif
        const auto wait=steady_clock::now()-base;
        if(wait>milliseconds(6))late++;
        worst=std::max<long long>(worst,duration_cast<microseconds>(wait).count());
        double atEntry=energy;
        for(int i=k;i<std::min(k+block,frames);i++){
            float &l=audio[2*i],&r=audio[2*i+1];
            events(*u,i);u->sample(l,r,110,true,false);
            if(!std::isfinite(l)||!std::isfinite(r))return 3;
            energy+=l*l+r*r;
        }
        if(k>=3*rate){post+=energy-atEntry;++blocks;if(energy>atEntry)++audible;}
        if(k*24>=snaps*rate){
            if(gestures&&snaps%6==0){
                const auto& state=swaps++%2?patch:alternate;
                u->apply(state,state,false);
            }
            ++snaps;
            auto display=u->snapshot();
            if(!display.empty()){
                auto count=[&](const std::string& key){
                    int n=0;
                    for(size_t j=0;(j=display.find(key,j))!=std::string::npos;j+=key.size())++n;
                    return n;
                };
                rails=count("\"railOnly\":true");
                active=count("\"sleeping\":false")-rails;
            }
            misses+=u->misses();auto msg=u->status();
            if(!msg.empty()){
                if(msg.find("overrun")==std::string::npos){std::cerr<<msg<<std::endl;return 4;}
                ++(k>=3*rate?warm:cold);
            }
        }
    }
    misses+=u->misses();bool failed=!u->status().empty();
    if(argc>3&&std::string(argv[3])=="test-29-active.json"&&active!=29)failed=true;
    u.reset();
    // Run an independent, unpaced full graph only after the live pass.
    auto ref=open();
    if(load(*ref)!=delay)return 5;
    int diff=0,first=-1;
    for(int i=0;i<frames;++i){
        float l,r;events(*ref,i);ref->sample(l,r,110,true,true);
        if(l!=audio[2*i]||r!=audio[2*i+1]){
            if(!diff)first=i;
            ++diff;
        }
    }
    auto err=ref->status();
    if(!err.empty()){std::cerr<<err<<std::endl;failed=true;}
    std::cout<<"PACING "<<(argc>3?argv[3]:"starter")<<" rate="<<rate<<" hostBlock="<<block
             <<" active="<<active<<" fixed rails="<<rails<<" view changes="<<swaps<<" latency="<<delay<<" samples energy="<<energy<<" UI checks="<<snaps
             <<" checks with underruns (first 3 s)="<<cold<<" (last 9 s)="<<warm
             <<" audible host blocks after warmup="<<audible<<"/"<<blocks<<" host wakes over 6 ms late="<<late
             <<" worst wake (us)="<<worst<<" overruns="<<misses
             <<" differing stereo frames="<<diff<<"/"<<frames<<" first="<<first<<std::endl;
    return !failed&&!cold&&!warm&&!misses&&!diff&&energy>1e-8&&post>1e-8?0:6;
}
