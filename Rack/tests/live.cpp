// SPDX-License-Identifier: AGPL-3.0-only
#include "Stream.h"
#include <iostream>
#include <thread>
#include <chrono>
#include <cmath>
using namespace std::chrono;
int main(int argc,char** argv){
    if(argc<3)return 2;
    auto u=std::make_unique<rack::Stream>(argv[1]);
    std::string patch=argc>3?rack::Machine::read(argv[3]):u->patch();
    int block=std::stoi(argv[2]),rate=48000;
    int delay=u->prepare(rate,block);
    u->apply(patch,patch,true);
    std::this_thread::sleep_for(milliseconds(300));
    auto start=steady_clock::now();
    int snaps=0,late=0,cold=0,warm=0;
    double energy=0;
    for(int k=0;k<rate*12;k+=block){
        auto base=start+nanoseconds((long long)k*1000000000/rate);
        std::this_thread::sleep_until(base);
        if(steady_clock::now()-base>milliseconds(6))late++;
        for(int j=0;j<block;j++){
            float l,r;u->sample(l,r,110,true,false);
            if(!std::isfinite(l+r))return 3;
            energy+=l*l+r*r;
        }
        if(k/2000>=snaps){
            ++snaps;u->snapshot();auto msg=u->status();
            if(!msg.empty()){
                if(msg.find("overrun")==std::string::npos){std::cerr<<msg<<std::endl;return 4;}
                ++(k>=3*rate?warm:cold);
            }
        }
    }
    std::cout<<"PACING "<<(argc>3?argv[3]:"starter")<<" rate="<<rate<<" hostBlock="<<block
             <<" latency="<<delay<<" samples energy="<<energy<<" UI checks="<<snaps
             <<" checks with underruns (first 3 s)="<<cold<<" (last 9 s)="<<warm
             <<" host wakes over 6 ms late="<<late<<std::endl;
    return energy>1e-8?0:5;
}
