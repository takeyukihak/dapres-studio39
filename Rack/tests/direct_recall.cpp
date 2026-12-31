// SPDX-License-Identifier: AGPL-3.0-only
#include <iostream>
#include <memory>
#include <vector>
#include <functional>
#include <thread>

// Deliver one full input interval while the restore thread holds the edit
// mutex. A held key has no second attack to repair a lost first event.
static thread_local std::function<void()> injectRecallNote;
static void afterRecall(){
    if(injectRecallNote){
        std::thread host(injectRecallNote);
        host.join();
    }
}
#define RACK_AFTER_RECALL afterRecall
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_AFTER_RECALL

static int firstNote(const char* resources){
    constexpr int frames=128*48;
    std::vector<float> reference(frames*2);
    int differences=0,active=0,audible=0;
    for(int pass=0;pass<2;++pass){
        auto s=std::make_unique<rack::Stream>(resources);
        auto patch=s->patch();
        const auto lead=s->prepare(48000,127,true);
        if(!s->status().empty())return 1;
        std::vector<float> audio((frames+lead)*2);
        auto sample=[&](int i){
            s->sample(audio[2*i],audio[2*i+1],110,false,!pass);
        };
        int played=0;
        auto onset=[&]{
            s->event(144,62,99);
            for(int i=0;i<48;++i)sample(i);
            ++played;
        };
        // Reference output comes from the unmodified full graph. For live
        // playback the host sees the new recall number before apply returns.
        rack::direct::Profile plan;
        if(pass)injectRecallNote=onset;
        s->apply(patch,patch,true,{},true,pass?&plan:nullptr);
        injectRecallNote={};
        if(!pass)onset();
        if(played!=1){std::cerr<<"First recall key was not scheduled"<<std::endl;return 1;}
        s->finishOfflineBlock();
        for(int i=48;i<frames+lead;++i){
            sample(i);
            if(i%384==383)s->finishOfflineBlock();
        }
        s->finishOfflineBlock();
        if(s->misses()||!s->status().empty())return 1;
        for(int i=0;i<frames;++i){
            const float l=audio[2*(lead+i)],r=audio[2*(lead+i)+1];
            if(!pass){reference[2*i]=l;reference[2*i+1]=r;active+=l||r;}
            else{
                audible+=l||r;
                differences+=l!=reference[2*i]||r!=reference[2*i+1];
            }
        }
    }
    std::cout<<"First key during recall: "<<frames<<" stereo frames, reference active="<<active
             <<" live active="<<audible<<" differences="<<differences<<std::endl;
    return !active||!audible||differences;
}
int main(int argc,char**argv){
    if(argc!=2)return 2;
    auto s=std::make_unique<rack::Stream>(argv[1]);
    const auto patch=s->patch();
    rack::direct::Profile plan;
    constexpr int length=48000;
    std::vector<float> ref(length*2);
    int failed=firstNote(argv[1]);
    for(int mode=0;mode<5;++mode){
        int dif=0,first=-1,active=0;
        for(int pass=0;pass<2;++pass){
            const auto latency=s->prepare(48000,127,true);
            if(!s->status().empty())return 3;
            for(int i=0;i<length;++i){
                if(i==53)s->event(144,53,99);
                if(i==20160+8&&mode!=0)s->event(144,65,87);
                if(i==20160+15){
                    s->apply(patch,patch,true,{},true,&plan);
                    if(mode==3)s->apply(patch,patch,true,{},true,&plan);
                }
                if(i==20160+24&&mode>=2)s->event(144,mode==4?42:71,103);
                if(i==35871)s->event(176,123,0);
                float l=0,r=0;
                s->sample(l,r,110,true,pass==0);
                if(i%480==479)s->finishOfflineBlock();
                if(pass==0){ref[2*i]=l;ref[2*i+1]=r;active+=l!=0||r!=0;}
                else if(ref[2*i]!=l||ref[2*i+1]!=r){if(!dif)first=i-20160-latency;++dif;}
            }
            if(s->misses()||!s->status().empty())return 4;
        }
        std::cout<<"case "<<mode<<" active="<<active<<" differences="<<dif<<" first="<<first<<std::endl;
        failed+=dif!=0||!active;
    }
    return failed?5:0;
}
