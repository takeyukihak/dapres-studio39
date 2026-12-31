// SPDX-License-Identifier: AGPL-3.0-only
#include <iostream>
#include <thread>
#include <chrono>
#include <atomic>
#include <cstring>
#include <vector>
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
struct Case {int rate,block;};
int main(int argc,char** argv){
    if(argc!=2)return 2;
    auto player=std::make_unique<rack::Stream>(argv[1]);
    auto original=std::make_unique<rack::Stream>(argv[1],rack::Ensemble::Scheduling::serial);
    for(auto row:{Case{44100,127},Case{48000,127},Case{96000,127},Case{48000,1024},Case{96000,1024}}){
        const int n=row.rate*3/4;
        std::vector<float> out(n*2);
        const auto latency=player->prepare(row.rate,row.block,true);
        if(original->prepare(row.rate,row.block,true)!=latency)return 3;
        original->status();player->status();
        hold=true;player->snapshot();
        for(int m=0;m<3000&&!parked;++m)std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(!parked)return 4;
        auto render=[&](rack::Stream& s,int i,bool offline,float* x){
            if(i%4011==83)s.event(144,62,100);
            if(i%4011==339)s.event(224,0,69);
            if(i%4011==1109)s.event(176,64,127);
            if(i%4011==2109)s.event(128,62,0);
            if(i%4011==2309)s.event(176,64,0);
            s.sample(x[0],x[1],i<n/2?110.f:93.375f,true,offline);
        };
        for(int i=0;i<n;++i)render(*player,i,false,&out[i*2]);
        if(!parked)return 5;
        const unsigned late=player->misses();hold=false;
        int diff=0,nonzero=0,first=-1;
        for(int i=0;i<n;++i){
            float ref[2]{};
            render(*original,i,true,ref);
            if(ref[0]||ref[1])++nonzero;
            if(ref[0]!=out[2*i]||ref[1]!=out[2*i+1]){
                ++diff;if(first<0)first=i;
            }
        }
        std::cout<<"rate="<<row.rate<<" block="<<row.block<<" latency="<<latency<<" frames="<<n<<" active="<<nonzero
                 <<" shadowLate="<<late<<" differences="<<diff<<" first="<<first<<std::endl;
        if(!nonzero||diff||!late||!original->status().empty())return 6;
    }
}
