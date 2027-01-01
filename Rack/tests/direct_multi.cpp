// SPDX-License-Identifier: AGPL-3.0-only
// Rack_direct_multi <resources> <test-29-active.json> [sample rate]
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <memory>
#include <vector>
#include <thread>
#include <stdexcept>
static std::atomic<bool> hold{false}, parked{false};
static void gate(const std::atomic<bool>& quit) {
    if (!hold) return;
    parked=true;
    while (hold && !quit) std::this_thread::sleep_for(std::chrono::microseconds(100));
    parked=false;
}
#define RACK_WORKER_TEST gate
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST
#include "direct/Select.h"
#include <utility>
// Feed the untouched 29-instrument fixture into this check before its audio passes.
static inline void checkMultiRoutes(const rack::direct::Select& routes, const juce::var& fixture) {
    using V = juce::var;
    using Plan = rack::direct::NetworkPlan;
    rack::direct::Profile profile;
    unsigned accepted=0, declined=0;
    auto set=[](const V& row, const char* name, const V& value) {
        row.getDynamicObject()->setProperty(name,value);
    };
    auto test=[&](const V& doc, const char* name, const char* midi, int inputs,
                  unsigned multiKey=0, double amount=.04) {
        V p=doc.clone();
        if(midi)set(p,"midi",midi);
        bool ok=routes.compile(p,profile);
        if(ok!=(inputs>=0))throw std::runtime_error(name);
        if(!ok){++declined;return;}
        ++accepted;
        const auto& n=profile.network;
        if(!n.enabled()||n.count!=unsigned(inputs)||n.multiMidi!=bool(multiKey)||
           (multiKey&&(n.keys[Plan::multiSlot]!=multiKey||n.amount[Plan::multiSlot]!=amount)))
            throw std::runtime_error(name);
    };
    // Reuse the output profile to expose stale selection after a receiver change.
    test(fixture,"missing midi",nullptr,28,114);
    test(fixture,"explicit off","off",28);
    test(fixture,"automatic receiver","auto",28,114);
    test(fixture,"explicit receiver","n14",28,114);
    test(fixture,"different voice","n1",-1);
    test(fixture,"listen selected","n29",-1);
    test(fixture,"unknown key","n99",-1);
    test(fixture,"malformed receiver","n14x",-1);
    auto d=fixture.clone();
    set(d,"midi",14);
    test(d,"numeric receiver",nullptr,-1);
    d=fixture.clone();
    set(d["nodes"][13],"key","n0042");
    set(d["edges"][13],"from","n0042");
    d["nodes"].getArray()->swap(0,13);
    d["edges"].getArray()->swap(1,13);
    test(d,"reordered auto","auto",28,10042);
    test(d,"renamed explicit","n0042",28,10042);
    test(d,"old destination","n14",-1);
    test(d,"lost leading zeroes","n42",-1);
    set(d["edges"][1],"amount",-.25);
    test(d,"negative amount","auto",28,10042,-.25);
    d=fixture.clone();
    set(d["nodes"][13]["p"]["yarns"],"enabled",false);
    test(d,"disabled auto","auto",-1);
    test(d,"disabled explicit","n14",-1);
    d=fixture.clone();
    set(d["nodes"][13]["p"]["yarns"],"external",true);
    test(d,"external clock","auto",-1);
    d=fixture.clone();
    set(d["nodes"][13]["p"],"note",61);
    test(d,"changed preset","n14",-1);
    d=fixture.clone();
    set(d["nodes"][0],"p",d["nodes"][13]["p"]);
    test(d,"two Multi receivers","auto",-1);
    for(auto mutation: {std::pair{"from","n1"},{"to","n2"},{"out","1"},{"input","strum"},{"id","w1"}}) {
        d=fixture.clone();
        set(d["edges"][13],mutation.first,mutation.second);
        test(d,mutation.first,"auto",-1);
    }
    d=fixture.clone();
    set(d["edges"][13],"from","n29");
    set(d["edges"][13],"to","n14");
    test(d,"reversed cable","auto",-1);
    d=fixture.clone();
    d["nodes"].getArray()->remove(13);
    d["edges"].getArray()->remove(13);
    test(d,"no Multi",nullptr,-1);
    test(d,"missing target","n14",-1);
    test(d,"no Multi, receiver off","off",27);
    d=fixture.clone();
    d["nodes"].getArray()->removeRange(14,15);
    d["nodes"].getArray()->removeRange(1,12);
    d["edges"].getArray()->removeRange(1,27);
    set(d["edges"][0],"to","n14");
    set(d,"listen","n14");
    test(d,"two-panel fallback","auto",-1);
    test(d,"two-panel off","off",0);
    d["nodes"].getArray()->remove(0);
    d["edges"].getArray()->clear();
    test(d,"single-panel fallback","n14",-1);
    test(d,"single-panel off","off",0);
    std::printf("Multi selection accepted=%u declined=%u\n",accepted,declined);
}


namespace {
using S=rack::Stream;
struct Pair {float l,r;};
using Audio=std::vector<Pair>;
static void require(bool cond,const char* detail){
    if(!cond){hold=false;throw std::runtime_error(detail);}
}
static int count(const Audio& a,const Audio& b,int start,int end,int* first=nullptr) {
    int bad=0;
    for(int i=start;i<end;++i)if(a[i].l!=b[i].l||a[i].r!=b[i].r){
        if(first&&*first<0)*first=i;
        ++bad;
    }
    return bad;
}
static void gesture(S& s,int i,int rate){
    const auto at=[=](int ms){return i==ms*rate/1000;};
    if(at(0))s.event(144,81,111);                     // first tick
    if(at(17))s.event(224,0,114);                     // bend
    if(at(35))s.event(176,64,127);                    // sustain
    if(at(42))s.event(128,81,0);
    if(at(49))s.event(144,74,102);
    if(at(52))s.event(144,74,0);
    if(at(63))s.event(176,121,0);                     // reset pedal and bend
    if(at(80))s.event(144,36,88);
    if(at(90))s.event(159,77,66);
    if(at(91))s.event(191,120,0);                     // other channel
    if(at(105))s.event(176,123,0);
    if(at(112))s.event(144,61,87);
    if(at(117))s.event(176,120,0);                    // same-channel cutoff
    if(at(140))s.event(144,42,92);
    if(at(151))for(int k=0;k<65;++k)s.event(144,k,91); // overflow -> panic
    if(at(167)){s.event(144,64,105);s.event(128,64,0);}
    if(at(187))s.event(144,93,80);
    if(at(199))s.event(176,64,127);
    if(at(211))s.event(128,93,0);
    if(at(222))s.event(176,64,0);
    if(at(229))s.event(144,68,110);
    if(at(272))s.event(128,68,0);                    // release during export
}
struct Fixture {
    std::unique_ptr<S> stream;
    rack::direct::Select routes;
    std::string raw;
    Fixture(const char* root,const char* patch):
        stream(std::make_unique<S>(root,rack::Ensemble::Scheduling::serial)),
        routes(stream->patch()),raw(rack::Machine::read(patch)){
        auto doc=juce::JSON::parse(juce::String::fromUTF8(raw.c_str()));
        const auto& node=doc["nodes"][13];
        require(doc["nodes"].size()==29&&doc["edges"].size()==28&&
                node["key"].toString()=="n14"&&node["p"]["id"].toString()=="yarns"&&
                bool(node["p"]["yarns"]["enabled"])&&doc["listen"].toString()=="n29"&&
                !doc.getDynamicObject()->hasProperty("midi"),"incorrect 29-voice test input");
        checkMultiRoutes(routes,doc);
    }
    int run(int rate){
        const int block=127,stop=rate/4;
        const auto lead=stream->prepare(rate,block,true);
        const int n=stop+lead+rate/16;
        int rejected=0;
        const auto render=[&](const char* mode,bool events,bool live){
            auto doc=juce::JSON::parse(juce::String::fromUTF8(raw.c_str()));
            if(mode)doc.getDynamicObject()->setProperty("midi",mode);
            const auto saved=mode?juce::JSON::toString(doc,true,17).toStdString():raw;
            rack::direct::Profile plan;
            const char* name=mode?mode:"implicit";
            if(live){
                const bool accepted=routes.compile(doc,plan);
                if(!accepted||plan.network.count!=28||!plan.network.keys[rack::direct::NetworkPlan::multiSlot]){
                    std::printf("rate=%d receiver=%s DECLINED graph=%d inputs=%u\n",rate,name,int(accepted),plan.network.count);
                    ++rejected;return Audio{};
                }
            }
            require(stream->prepare(rate,block,true)==lead,"latency changed");
            stream->apply(saved,saved,true,{},true,live?&plan:nullptr);
            require(stream->status().empty(),"restore failed");
            if(live){
                hold=true;stream->snapshot();
                for(int k=0;k<5000&&!parked;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
                require(parked,"worker did not stop");
            }
            Audio out(n);
            int active=0,tail=0;
            for(int i=0;i<n;++i){
                if(i==stop){
                    if(live){require(parked,"worker escaped");hold=false;}
                    stream->finishOfflineBlock();
                    const auto missing=stream->misses();
                    const auto status=stream->status();
                    require(live?(missing>0&&status.find("overrun")!=std::string::npos):(!missing&&status.empty()),"worker pause was ineffective");
                }
                if(events)gesture(*stream,i,rate);
                auto& a=out[i];
                stream->sample(a.l,a.r,110.f,true,!live||i>=stop);
                require(std::isfinite(a.l)&&std::isfinite(a.r),"nonfinite samples");
                if(a.l||a.r){active+=i<stop;tail+=i>=stop+lead;}
            }
            stream->finishOfflineBlock();
            require(stream->status().empty(),"failed drain");
            require(active&&tail,"inactive live or export");
            return out;
        };
        const auto off=render("off",true,false);
        const auto automatic=render(nullptr,true,false);
        const auto manual=render("n14",true,false);
        const auto untouched=render(nullptr,false,false);
        int wrong=0;
        const int explicitDiff=count(automatic,manual,0,n);
        // Require a change before any channel cutoffs or panic can reset the master level.
        const int impact=count(automatic,untouched,lead,lead+rate*80/1000);
        const int offDiff=count(off,untouched,0,n);
        std::printf("rate=%d delay=%d n14Diff=%d offDiff=%d noteImpact=%d\n",rate,lead,explicitDiff,offDiff,impact);
        std::fflush(stdout);
        wrong+=!!explicitDiff+!!offDiff+!impact;
        for(auto mode:std::vector<const char*>{"off",nullptr,"auto","n14"}){
            const auto output=render(mode,true,true);
            if(output.empty())continue;
            const auto& baseline=mode&&std::string(mode)=="off"?off:automatic;
            int first=-1;
            int live=count(output,baseline,0,stop+lead,&first),bounce=count(output,baseline,stop+lead,n,&first);
            std::printf("rate=%d receiver=%s liveDiff=%d/%d exportDiff=%d/%d first=%d\n",rate,mode?mode:"implicit",live,stop+lead,bounce,n-stop-lead,first);
            std::fflush(stdout);
            wrong+=!!live+!!bounce;
        }
        return wrong?1:rejected?40:0;
    }
};
}
int main(int argc,char** argv){
    if(argc!=3&&argc!=4)return 2;
    try{
        Fixture test(argv[1],argv[2]);
        if(argc==4){
            const int rate=std::stoi(argv[3]);
            if(rate!=44100&&rate!=48000&&rate!=96000)return 2;
            return test.run(rate);
        }
        int rc=0;
        for(int rate:{48000,44100,96000})rc|=test.run(rate);
        return rc;
    }catch(const std::exception& e){std::fprintf(stderr,"%s\n",e.what());return 3;}
}
