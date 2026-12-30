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
    // Every frame in a span has a separate host request. Exercise
    // changing tempo, note and controller states across all span sizes.
    reference.reset();live.reset();
    const auto fan=reference.read(argv[2]);
    reference.patch(fan);live.patch(fan);
    reference.io.fill(0);reference.io[97]=1;reference.io[291]=2;
    live.io=reference.io;reference.render();live.render();
    if(!live.concurrent())return 12;
    rack::Ensemble::Batch data{};
    int t=0;
    for(int k=0;k<96;k++){
        unsigned count=k%rack::Ensemble::span+1;
        for(unsigned i=0;i<count;i++,t++){
            auto& v=data[i];v.fill(0);v[96]=90+t%77;v[97]=1;v[291]=2;
            if(t%11==0||t%11==6){
                v[98]=1;v[99]=t%11==0?144:128;v[100]=48+(t/11)%20;v[101]=99;
            }
        }
        auto requests=data;
        live.renderBatch(data,count);
        for(unsigned i=0;i<count;i++){
            reference.io=requests[i];reference.render();
            for(int j=0;j<96;j++)if(reference.io[j]!=data[i][j])return 13;
            frames+=48;
        }
        if(reference.frame()!=live.frame())return 14;
        ++meters;
    }
    // Re-preparing a loaded instrument need not restore its preset again.
    // Check an offline-first start, a live start, both mode transitions
    // and a new live start after the last batch, with no intervening edits.
    for(int pass=0;pass<3;++pass){
        reference.reset();live.reset();
        if(pass==1){
            // Force the reference to rebuild while the live path can reuse
            // a freshly reset graph. The first frame must already agree.
            reference.patch(fan);
            reference.reset();live.reset();
            if(reference.frame()!=live.frame())return 18;
            ++meters;
        }
        for(int i=0;i<144;++i){
            reference.io.fill(0);reference.io[96]=120;reference.io[97]=1;
            reference.io[291]=pass==0?(i<48?0:2):(pass==1&&i>=48&&i<96?0:2);
            if(i==8||i==111){
                reference.io[98]=1;reference.io[99]=i==8?144:128;
                reference.io[100]=56;reference.io[101]=96;
            }
            live.io=reference.io;
            reference.render();live.render();
            if(!live.concurrent())return 15;
            for(int j=0;j<96;++j)if(reference.io[j]!=live.io[j])return 16;
            frames+=48;
            if(i%12==11){
                if(reference.frame()!=live.frame())return 17;
                ++meters;
            }
        }
    }
    std::cout<<"Verified host reset and offline/live transitions"<<std::endl;
    std::cout<<"Matched serial rendering for "<<frames<<" stereo frames and "<<meters<<" displays"<<std::endl;
 }catch(const std::exception& e){std::cerr<<e.what()<<std::endl;return 7;}
}
