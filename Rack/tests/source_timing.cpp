// SPDX-License-Identifier: AGPL-3.0-only
#include "SourceTiming.h"
#include <cmath>
#include <iostream>

// Independently enumerate every host sample and the rightmost source
// tap used by the renderer. Compare the interval and its sending block.
static long long lastTap(int index,int rate){
    const double p=double(index)*48000./rate;
    auto whole=static_cast<long long>(p);
    if(float(p-double(whole))!=0.f)whole+=2;
    return whole;
}
int main(){
    int corrected=0;
    long long checked=0,samples=0;
    for(int rate:{8000,11025,32000,44100,47999,48000,64000,88200,96000,176400,192000})
    for(int block:{1,64,95,127,128,256,512,1024,8192})
    for(int intel:{0,1}){
        const int base=int(std::ceil(rate*.016));
        const int delay=base+std::max(4*std::min(block,int(rate*.034))+intel*std::min(block,int(rate*.02)),
                                      std::min(block,int(rate*.20)));
        // Include partial terminal callbacks and single-frame tails.
        const int frames=2*rate+1;
        for(int begin=0;begin<frames;begin+=block){
            const int count=std::min(block,frames-begin);
            const int last=begin+count-1-delay;
            if(last<0)continue;
            long long end=-1;
            for(int i=std::max(0,begin-delay);i<=last;++i){
                end=std::max(end,lastTap(i,rate));
                ++samples;
            }
            const auto actual=lastRackSourceTick(last,count,rate);
            if(actual!=end/48)return 1;
            ++checked;
        }
    }
    // Both reported latencies. Include the probe's rounded final block.
    for(int delay:{2044,2171}){
        constexpr int rate=96000,block=127;
        const auto send=[](long long tick){return ((tick+1)*rate-1)/1000/block;};
        int changed=0;
        for(int b=0;b<1512;++b){
            const int last=(b+1)*block-1-delay;
            if(last<0)continue;
            long long expected=-1;
            for(int i=std::max(0,last-block+1);i<=last;++i)
                expected=std::max(expected,send(lastTap(i,rate)/48));
            const auto chosen=send(lastRackSourceTick(last,block,rate));
            if(chosen!=expected)return 2;
            if(send(lastTap(last,rate)/48)!=chosen)++changed;
        }
        if(changed!=16)return 3;
        corrected+=changed;
    }
    if(lastRackSourceTick(6718,127,96000)!=70||lastRackSourceTick(6718,1,96000)!=69)return 4;
    std::cout<<"Source timing: "<<samples<<" samples across "<<checked
             <<" callbacks matched. 96 kHz, 127 frames: "<<corrected<<" corrected across both latencies.\n";
}
