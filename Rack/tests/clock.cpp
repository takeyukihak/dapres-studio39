// SPDX-License-Identifier: AGPL-3.0-only
#include "Machine.h"
#include <iostream>
#include <chrono>
int main(int argc,char**argv){
 try {
    if(argc<2)return 2;
    rack::Machine m(argv[1]);auto s=m.open();
    std::cout<<"Initial state "<<s.size()<<" bytes\n";
    m.patch(argc>2?m.read(argv[2]):s);
    m.io[96]=120;m.io[97]=1;
    double energy=0;
    for(int k=0;k<3;k++){
      auto a=std::chrono::steady_clock::now();
      for(int i=0;i<1100;++i){
        m.render();
        for(int j=0;j<96;++j){
            float y=m.io[j];if(!std::isfinite(y)||std::abs(y)>10)return 3;
            energy+=double(y)*y;
        }
        if(i%40==0&&m.frame().empty())return 5;
      }
      std::cout<<"1.1 s -> "<<std::chrono::duration<double>(std::chrono::steady_clock::now()-a).count()<<" s, square sum "<<energy<<"\n";
    }
    m.reset();
    return energy>1e-10?0:6;
 }catch(const std::exception&e){std::cerr<<e.what()<<std::endl;return 4;}
}
