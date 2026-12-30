// SPDX-License-Identifier: AGPL-3.0-only
#include "Stream.h"
#include <iostream>
int main(int argc,char** argv){
    if(argc<3)return 1;
    try{
        auto s=std::make_unique<rack::Stream>(argv[1]);
        const auto patch=rack::Machine::read(argv[2]);
        const auto old=s->patch();
        s->prepare(48000,1024);
        s->reset();
        s->apply(patch,patch,true,{},true);
        bool failed=false;
        for(int pass=0;pass<2;pass++){
            auto current=s->patch();
            auto error=s->status();
            std::cout<<"Restored bytes "<<current.size()<<", revision "<<s->version()
                     <<", unchanged "<<(current==old)<<", status "<<error<<std::endl;
            failed|=current==old||!error.empty()||!s->version();
            if(pass)break;
            for(int i=0;i<12000;i++){
                float l,r;s->sample(l,r,0,false,true);
            }
            s->finishOfflineBlock();
        }
        return failed?2:0;
    }catch(const std::exception& e){std::cerr<<e.what()<<std::endl;return 3;}
}
