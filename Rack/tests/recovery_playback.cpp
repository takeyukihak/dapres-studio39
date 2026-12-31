// SPDX-License-Identifier: AGPL-3.0-only
// Freeze the worker in between independent batches. Feed six 1,024-frame
// host callbacks during every 64 internal milliseconds. Do not change
// production scheduling or use wall time to decide which samples to test.
#include <atomic>
#include <chrono>
#include <thread>
#include <vector>
#include <memory>
#include <iostream>
namespace {
std::atomic<bool> idle{false};
std::atomic<unsigned long long> nextPause{0},parkedAt{0};
void park(const std::atomic<bool>& closing,unsigned long long delivered){
    const auto expected=nextPause.load();
    if(!expected||delivered<expected)return;
    parkedAt=delivered;
    while(nextPause==expected&&!closing)std::this_thread::sleep_for(std::chrono::microseconds(100));
    parkedAt=0;
}
bool parked(){
    for(int i=0;i<8000&&parkedAt<nextPause;++i)
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    if(parkedAt==nextPause)return true;
    nextPause=0;
    return false;
}
}
// Pause at the same accepted ticket in both versions, even if a worker
// discards a request instead of advancing the corresponding processor.
#define RACK_WORKER_TEST(closing) park((closing),delivered.load())
#define RACK_IDLE_CHECK(desired,active,exiting) idle=true
#include <Stream.h>
#undef RACK_IDLE_CHECK
#undef RACK_WORKER_TEST
#ifdef RACK_INLINE_STARTER
#error This test exercises the worker-only path
#endif

static int compare(const char* path,const std::string& patch,int spans,int expectedMisses){
    using namespace std::chrono_literals;
    constexpr int rate=96000,block=1024,step=96,warm=9*block,initial=12*block;
    constexpr int live=5*block,bounce=24*block;
    std::vector<float> ref;
    int bad=0;
    for(int trial=0;trial<2;trial++){
        auto s=std::make_unique<rack::Stream>(path,trial?
                rack::Ensemble::Scheduling::automatic:rack::Ensemble::Scheduling::serial);
        const auto delay=s->prepare(rate,block);
        s->apply(patch,patch,true);
        for(int k=0;!s->version()&&k<20000;k++)std::this_thread::sleep_for(1ms);
        if(!s->version()||!s->status().empty()||s->prepare(rate,block,true)!=delay)return 2;
        const int fixed=initial+spans/4*3*block;
        // End the pause after the given number of expired ticks, retaining
        // headroom for every sample in the first five live callbacks.
        const int total=expectedMisses?delay+expectedMisses*step-step/2:fixed;
        const int wanted=(total-delay+2)/step+1;
        if(total<fixed||(warm+total+live-delay+2)/step>=(warm+total)/step)return 3;
        unsigned frame=0,nonzero=0,liveDiff=0,exportDiff=0;
        auto feed=[&](int n,bool offline,bool compare=false){
            for(int k=0;k<n;k++){
                float l=0,r=0;
                s->sample(l,r,110.f,true,offline);
                if(compare){
                    if(!trial){ref.push_back(l);ref.push_back(r);}
                    else if(l!=ref[2*frame]||r!=ref[2*frame+1]){
                        if(offline)++exportDiff;
                        else ++liveDiff;
                    }
                    ++frame;
                    nonzero+=l!=0||r!=0;
                }
            }
        };
        feed(warm,true);s->finishOfflineBlock();
        if(s->misses()||!s->status().empty())return 4;
        if(!trial){
            feed(total,true);feed(live+bounce,true,true);s->finishOfflineBlock();
            if(!nonzero||s->misses()||!s->status().empty())return 5;
            continue;
        }
        nextPause=warm/step;s->snapshot();if(!parked())return 6;
        feed(initial,false);
        for(int i=0;i<spans;i++){
            nextPause=warm/step+(i+1)*rack::Ensemble::span;
            if(!parked())return 7;
            if(i%4!=3)feed(block,false);
        }
        feed(total-fixed,false);
        idle=false;nextPause=0;
        for(int k=0;!idle&&k<20000;k++)std::this_thread::sleep_for(1ms);
        if(!idle)return 8;
        auto expired=s->misses();
        feed(live,false,true);feed(bounce,true,true);s->finishOfflineBlock();
        auto extra=s->misses()-expired;
        auto status=s->status();
        std::cout<<"rate="<<rate<<" block="<<block<<" spans="<<spans
                 <<" delay="<<delay<<" initial_misses="<<expired<<"/"<<wanted
                 <<" added="<<extra<<" active="<<nonzero
                 <<" liveDiff="<<liveDiff<<"/"<<live
                 <<" exportDiff="<<exportDiff<<"/"<<bounce<<std::endl;
        if(unsigned(wanted)!=expired||extra||!nonzero||status.find("overrun")==std::string::npos)return 9;
        bad+=liveDiff||exportDiff;
    }
    return bad?1:0;
}
int main(int argc,char**argv){
    if(argc!=3)return 2;
    auto patch=rack::Machine::read(argv[2]);
    auto first=compare(argv[1],patch,16,0);
    if(first>1)return first;
    auto bad=first|compare(argv[1],patch,72,662);
    if(bad>1)return bad;
    for(int spans:{96,100,112}){
        auto result=compare(argv[1],patch,spans,0);
        if(result>1)return result;
        bad|=result;
    }
    return bad;
}
