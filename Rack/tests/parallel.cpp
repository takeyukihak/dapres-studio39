// SPDX-License-Identifier: AGPL-3.0-only
#include "Ensemble.h"
#include <iostream>
#include <fstream>
#include <chrono>
int main(int argc,char** argv){
 if(argc<3)return 2;
 try{
    rack::Machine reference(argv[1]);
    rack::Ensemble live(argv[1]);
    live.open();reference.open();
    int frames=0,meters=0;
    for(int n=2;n<argc;n++){
        auto patch=reference.read(argv[n]);
        if(live.patch(patch)!=reference.patch(patch))return 4;
        for(int i=0;i<192;i++){
            for(rack::Machine* m:{&reference,static_cast<rack::Machine*>(&live)}){
                m->io[96]=i<73?110:134;
                m->io[97]=1;
                m->io[98]=(i==80||i==117)?1:0;
                m->io[99]=i==80?144:128;m->io[100]=54;m->io[101]=90;
                m->io[291]=2;
            }
            reference.render();live.render();
            for(int j=0;j<96;j++){
                if(!std::isfinite(live.io[j])||live.io[j]!=reference.io[j]){
                    std::cerr<<argv[n]<<" block "<<i<<" sample "<<j<<" "<<live.io[j]<<" vs "<<reference.io[j]<<std::endl;
                    return 5;
                }
            }
            frames+=48;
            if(i%25==0||i%48==47){
                const auto a=reference.frame(),b=live.frame();
                if(a!=b){
                    std::cerr<<argv[n]<<" block "<<i<<" meter mismatch"<<std::endl;
                    std::ofstream("check-serial.json")<<a;std::ofstream("check-parallel.json")<<b;
                    return 6;
                }
                ++meters;
            }
        }
    }
    std::cout<<"Matched serial rendering for "<<frames<<" stereo frames and "<<meters<<" displays"<<std::endl;
 }catch(const std::exception& e){std::cerr<<e.what()<<std::endl;return 7;}
}
