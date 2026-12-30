// SPDX-License-Identifier: AGPL-3.0-only
#include "Stream.h"
#include <iostream>
#include <vector>
int main(int argc,char** argv){
 if(argc<2)return 2;
 // Replay a transient miss followed by a sustained stall. A drop
 // decision may never consume a future or offline request.
 rack::Recovery recovery;
 for(int t=0;t<48;t++)if(recovery.skip(t,47,90,false))return 8;
 if(recovery.skip(48,47,190,false))return 9;
 for(int t=49;t<249;t++){
    if(recovery.skip(t,248,180,false)!=(t>=97))return 10;
 }
 if(recovery.skip(249,248,252,false)||!recovery.skip(250,270,192,false)||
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
