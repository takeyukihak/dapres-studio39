// SPDX-License-Identifier: AGPL-3.0-only
// Rack_direct_views <resources> <test-29-active.json>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <memory>
#include <stdexcept>
#include <string>
#include <thread>
#include <utility>
#include <vector>

static std::atomic<bool> hold{false},parked{false};
static void gate(const std::atomic<bool>& quit){
    if(!hold)return;
    parked=true;
    while(hold&&!quit)std::this_thread::sleep_for(std::chrono::microseconds(100));
    parked=false;
}
#define RACK_WORKER_TEST gate
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST
#include "direct/Select.h"

namespace {
using juce::JSON;
using juce::var;
using Stream=rack::Stream;
struct Frame{float l,r;};
using Audio=std::vector<Frame>;
constexpr int rate=48000,block=127,warm=48*320;
void check(bool condition,const char* what){
    if(!condition){hold=false;throw std::runtime_error(what);}
}
var decode(const std::string& text){return JSON::parse(juce::String::fromUTF8(text.c_str()));}
std::string encode(const var& doc){return JSON::toString(doc,true,17).toStdString();}

struct Test {
    std::unique_ptr<Stream> engine;
    rack::direct::Select routes;
    std::string source;
    bool wide;
    int lead,stop;
    Test(const char* root,const char* path,int ms=250):
        engine(std::make_unique<Stream>(root,rack::Ensemble::Scheduling::serial)),
        routes(engine->patch()),source(path?rack::Machine::read(path):engine->patch()),
        wide(path!=nullptr),lead(engine->prepare(rate,block,true)),stop(warm+48*ms){
        const auto doc=decode(source);
        check(doc["nodes"].size()==(wide?29:3),"invalid fixture");
        if(wide)check(doc["edges"].size()==28&&doc["listen"].toString()=="n29","invalid routing");
        check(lead>0&&lead<stop-warm,"invalid latency");
    }
    // Use the same state, key and selection as an editor message. The
    // reference deliberately gives the audio thread no direct profile.
    void apply(bool live,bool recall,bool imprint,double level){
        auto doc=decode(source);
        auto* obj=doc.getDynamicObject();
        check(obj&&!obj->hasProperty("actions"),"unexpected action");
        obj->setProperty("view",imprint?"imprint":"hardware");
        obj->setProperty("volume",level);
        const auto raw=encode(doc);
        rack::direct::Profile profile;
        check(routes.compile(doc,profile),"selector declined");
        check(wide?(profile.network.multiMidi&&profile.network.count==28):!profile.network.enabled(),
              "incorrect profile");
        obj->removeProperty("actions");
        const auto state=encode(doc);
        std::string key;
        if(!recall){
            obj->removeProperty("volume");obj->removeProperty("view");
            key=encode(doc);
        }
        engine->apply(raw,state,recall,std::move(key),recall,live?&profile:nullptr);
    }
    void state(bool imprint,double level){
        auto doc=decode(engine->patch());
        check(doc["view"].toString()==(imprint?"imprint":"hardware")&&double(doc["volume"])==level,
              "wrong saved page or volume");
    }
    Audio render(bool live,bool views,bool change){
        auto& s=*engine;
        check(s.prepare(rate,block,true)==lead,"latency changed");
        apply(live,true,false,.5);
        check(s.status().empty(),"recall failed");
        Audio out(stop+lead+48*80);
        int prefix=0;
        for(int i=0;i<int(out.size());++i){
            if(i==warm){
                s.finishOfflineBlock();
                check(prefix>0&&s.status().empty(),"inactive or late prefix");
                if(live){
                    hold=true;s.snapshot();
                    for(int j=0;j<5000&&!parked;++j)std::this_thread::sleep_for(std::chrono::milliseconds(1));
                    check(parked,"unable to pause graph");
                }
                // A stopped host can issue no callbacks while its editor
                // keeps switching pages. There is no audio between edits.
                if(views)for(int j=0;j<256;++j)apply(live,false,j%2==0,.5);
                if(change){
                    if(views)apply(live,false,false,.75);
                    apply(live,false,true,.25);
                }
                state(change,change?.25:.5);
            }
            if(i==stop){
                if(live){check(parked,"worker escaped");hold=false;}
                s.finishOfflineBlock();
                const auto misses=s.misses();
                const auto message=s.status();
                check(live?(misses&&message.find("overrun")!=std::string::npos):
                            (!misses&&message.empty()),"worker pause not observed");
                state(change,change?.25:.5);
            }
            if(i==0)s.event(144,54,100);
            if(i==48*80)s.event(128,54,0);
            if(i==warm)s.event(144,81,111);
            if(i==warm+48*32)s.event(224,0,114);
            if(i==warm+48*61)s.event(128,81,0);
            if(i==warm+48*82)s.event(144,42,92);
            if(i==stop+48*14)s.event(128,42,0);
            auto& f=out[i];
            // The long interruption crosses the packet limit. Preserve
            // controls on both sides, including an event within a tick.
            const bool extended=stop>warm+48*250;
            if(extended){
                if(i==warm+48*976+31)s.event(176,64,127);
                if(i==warm+48*1024+1)s.event(128,42,0);
                if(i==warm+48*1025+7)s.event(144,67,100);
                if(i==warm+48*1120+3)s.event(224,3,40);
                if(i==warm+48*1183)s.event(176,64,0);
                if(i==warm+48*1388)s.event(128,67,0);
            }
            const float tempo=extended&&i>=warm+48*1024&&i<warm+48*1311?133.375f:110.f;
            s.sample(f.l,f.r,tempo,true,!live||i>=stop);
            check(std::isfinite(f.l)&&std::isfinite(f.r),"nonfinite output");
            if(i<warm){
                if(f.l||f.r)++prefix;
                if(i%384==383)s.finishOfflineBlock();
            }
        }
        s.finishOfflineBlock();
        check(s.status().empty(),"drain failed");
        return out;
    }
    int sustained(){
        const auto ref=render(false,false,true);
        const auto got=render(true,true,true);
        int diff=0,active=0,first=-1,tail=0;
        for(int i=0;i<int(ref.size());++i){
            if(ref[i].l||ref[i].r)++active;
            if(ref[i].l!=got[i].l||ref[i].r!=got[i].r){
                if(first<0)first=i;
                ++diff;
                if(i>=stop+lead)++tail;
            }
        }
        std::printf("nodes=%d heldMs=%d frames=%d active=%d diff=%d bounceDiff=%d first=%d\n",
                    wide?29:3,(stop-warm)/48,int(ref.size()),active,diff,tail,first);
        return diff||!active;
    }
    int run(){
        // Independent references get no page burst. Only the final
        // volume can change the sound when no interval has elapsed.
        const auto baseline=render(false,false,false),quieter=render(false,false,true);
        int impact=0;
        for(int i=warm+lead;i<stop;++i)
            impact+=baseline[i].l!=quieter[i].l||baseline[i].r!=quieter[i].r;
        check(impact>0,"volume insensitive comparison");
        int failed=0;
        for(int mode=0;mode<3;++mode){
            const auto& ref=mode==2?quieter:baseline;
            const auto got=render(true,mode!=0,mode==2);
            int before=0,held=0,tail=0,bounce=0,active=0,first=-1;
            for(int i=0;i<int(ref.size());++i){
                if(i>=warm+lead&&i<stop&&(got[i].l||got[i].r))++active;
                if(got[i].l==ref[i].l&&got[i].r==ref[i].r)continue;
                if(first<0)first=i;
                if(i<warm+lead)++before;
                else if(i<stop)++held;
                else if(i<stop+lead)++tail;
                else ++bounce;
            }
            std::printf("nodes=%d views=%d level=%.2f frames=%d activeHeld=%d volumeImpact=%d prefixDiff=%d heldDiff=%d tailDiff=%d bounceDiff=%d first=%d\n",
                        wide?29:3,mode?256:0,mode==2?.25:.5,int(ref.size()),active,impact,before,held,tail,bounce,first);
            failed|=!active||first>=0;
        }
        return failed;
    }
};
}
int main(int argc,char** argv){
    if(argc!=3)return 2;
    std::setvbuf(stdout,nullptr,_IOLBF,0);
    try{
        int rc=Test(argv[1],argv[2]).run();
        rc|=Test(argv[1],nullptr).run();
        rc|=Test(argv[1],argv[2],1536).sustained();
        rc|=Test(argv[1],nullptr,1536).sustained();
        return rc;
    }catch(const std::exception& e){std::fprintf(stderr,"%s\n",e.what());return 3;}
}
