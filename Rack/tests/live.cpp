// SPDX-License-Identifier: AGPL-3.0-only
#include <iostream>
#include <thread>
#include <chrono>
#include <atomic>
#include <cmath>
#include <vector>
// Only the graph worker writes these observations. Read them after joining
// that worker. No allocation, locks or console output during a measurement.
namespace pacing {
using Clock=std::chrono::steady_clock;
struct Timing {
    long long peak=0;
    unsigned overTen=0;
};
std::atomic<bool> recording{false};
Timing audioSpan,edit,display,waitForInput;
struct Observation {
    Timing& part;
    const bool enabled=recording.load(std::memory_order_relaxed);
    const Clock::time_point start=enabled?Clock::now():Clock::time_point{};
    ~Observation(){
        if(!enabled)return;
        const auto us=std::chrono::duration_cast<std::chrono::microseconds>(Clock::now()-start).count();
        if(us>part.peak)part.peak=us;
        if(us>10000)++part.overTen;
    }
};
}
#if defined(RACK_TRACE_LANES)
#include "Lanes.h"
#endif
#define RACK_TIME_SCOPE(name) ::pacing::Observation observation{::pacing::name}
#include "Stream.h"
#undef RACK_TIME_SCOPE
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
        // A cold wide patch can initialize several independent runtimes.
        // This timeout is for loading only. Playback always runs against
        // absolute deadlines from the first sample.
        for(int k=0;k<20000&&!stream.version();++k)std::this_thread::sleep_for(milliseconds(1));
        if(!stream.version()||!stream.status().empty())throw std::runtime_error("Cannot prepare test patch");
        // Some hosts prepare again immediately after restoring a preset.
        // At 96 kHz start the live test directly after that second prepare.
        if(rate==96000&&stream.prepare(rate,block)!=delay)
            throw std::runtime_error("Latency changed after repeated prepare");
        return delay;
    };
    const int delay=load(*u),frames=rate*12;
    std::vector<float> audio(frames*2);
    std::vector<steady_clock::time_point> arrivals((frames+block-1)/block);
    std::vector<unsigned> lost(arrivals.size());
    pacing::recording=true;
    #if defined(__APPLE__)
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE,0);
    mach_timebase_info_data_t info{};
    mach_timebase_info(&info);
    // A single long timer can be coalesced by the test machine. Use
    // absolute deadlines and a short final spin on the driver thread.
    // Neither the audio worker nor the host callback uses this loop.
    const auto ticks=[&](uint64_t ns){return ns*info.denom/info.numer;};
    const auto guard=ticks(400000),chunk=ticks(200000);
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
        auto target=origin+ticks((uint64_t)k*1000000000/rate);
        for(;;){
            auto now=mach_absolute_time();
            if(now>=target)break;
            if(target-now>guard)mach_wait_until(std::min<uint64_t>(target-guard,now+chunk));
            else std::atomic_signal_fence(std::memory_order_acq_rel);
        }
        #else
        std::this_thread::sleep_until(base);
        #endif
        arrivals[k/block]=steady_clock::now();
        const auto wait=arrivals[k/block]-base;
        if(wait>milliseconds(6))late++;
        worst=std::max<long long>(worst,duration_cast<microseconds>(wait).count());
        double atEntry=energy;
        const unsigned prior=u->misses();
        for(int i=k;i<std::min(k+block,frames);i++){
            float &l=audio[2*i],&r=audio[2*i+1];
            events(*u,i);u->sample(l,r,110,true,false);
            if(!std::isfinite(l)||!std::isfinite(r))return 3;
            energy+=l*l+r*r;
        }
        lost[k/block]=u->misses()-prior;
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
    pacing::recording=false;
    misses+=u->misses();bool failed=!u->status().empty();
    if(argc>3&&std::string(argv[3]).find("test-29-active.json")!=std::string::npos&&active!=29)failed=true;
    if(gestures&&swaps!=48)failed=true;
    const double seconds=duration<double>(steady_clock::now()-start).count();
    if(seconds<double(frames-block)/rate-0.001)failed=true;
    // Compare actual callback arrivals after playback. Even a long nominal
    // lead can collapse if the driver delivers adjacent buffers in a burst.
    // This describes the timing, never excuses a missing interval.
    unsigned affected=0,tight=0,tightMissed=0,run=0,longest=0;
    long long minimum=1000000;
    for(int k=0;k<frames;k+=block){
        int last=std::min(k+block,frames)-1-delay;
        if(last<0)continue;
        const double pos=double(last)*48000./rate;
        auto n=(long long)pos;
        auto tick=(n+(pos==n?0:2))/48;
        auto source=((tick+1)*rate-1)/1000;
        auto gap=duration_cast<microseconds>(arrivals[k/block]-arrivals[source/block]).count();
        minimum=std::min<long long>(minimum,gap);
        if(gap<1000)++tight;
        if(lost[k/block]){
            ++affected;if(gap<1000)++tightMissed;
            run+=lost[k/block];longest=std::max(longest,run);
        }else run=0;
    }
    std::cout<<"Callback timing: minimum lead (us)="<<minimum
             <<" blocks below 1 ms="<<tight<<" affected blocks="<<affected
             <<" affected below 1 ms="<<tightMissed
             <<" most overruns across consecutive affected blocks="<<longest<<std::endl;
    // Switch directly out of a faster-than-real-time bounce. The first
    // returned live block must already be in the latency queue.
    if(argc>3&&std::string(argv[3]).find("test-29-active.json")!=std::string::npos){
        for(int pass=0;pass<2;++pass){
            const int size=256;
            const int lead=u->prepare(rate,size);
            if(lead<=size)return 7;
            std::vector<float> take;
            for(int k=0;k<121;++k){
                for(int j=0;j<size;++j){
                    float l,r;u->sample(l,r,110,true,k!=120);
                    take.push_back(l);take.push_back(r);
                }
                if(k!=120)u->finishOfflineBlock();
            }
            if(u->misses()||!u->status().empty())return 8;
            auto control=std::make_unique<rack::Stream>(argv[1],rack::Ensemble::Scheduling::serial);
            if(control->prepare(rate,size)!=lead)return 9;
            control->apply(patch,patch,true);
            for(int k=0;k<20000&&!control->version();++k)std::this_thread::sleep_for(milliseconds(1));
            if(!control->version())return 10;
            for(int i=0;i<121*size;i++){
                float l,r;control->sample(l,r,110,true,true);
                if(take[2*i]!=l||take[2*i+1]!=r)return 11;
            }
            if(!control->status().empty())return 12;
        }
        std::cout<<"Bounce to live: two resets, 61952 stereo frames matched"<<std::endl;
    }
    u.reset();
#if defined(RACK_TRACE_LANES)
    if(!lanes::report())failed=true;
#endif
    auto report=[](const char* name,const pacing::Timing& part){
        std::cout<<" "<<name<<"="<<part.peak<<"/"<<part.overTen;
    };
    std::cout<<"Worker peak (us) / count above 10 ms:";
    report("render",pacing::audioSpan);report("edit",pacing::edit);report("display",pacing::display);report("input-wait",pacing::waitForInput);
    std::cout<<std::endl;
    // Run an independent, unpaced full graph only after the live pass.
    auto ref=std::make_unique<rack::Stream>(argv[1],rack::Ensemble::Scheduling::serial);
    if(load(*ref)!=delay)return 5;
    int diff=0,first=-1;
    auto referenceStart=steady_clock::now();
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
             <<" live seconds="<<seconds<<" full graph seconds="<<duration<double>(steady_clock::now()-referenceStart).count()
             <<" worst wake (us)="<<worst<<" overruns="<<misses
             <<" differing stereo frames="<<diff<<"/"<<frames<<" first="<<first<<std::endl;
    return !failed&&!cold&&!warm&&!misses&&!diff&&energy>1e-8&&post>1e-8?0:6;
}
