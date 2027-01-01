// SPDX-License-Identifier: AGPL-3.0-only
// edge <resources> <test-29-active.json> [rate] [case|all] [both|auto|n14|off|reference]
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <memory>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

static std::atomic<bool> hold{false}, parked{false};
static void gate(const std::atomic<bool>& quit) {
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
using S=rack::Stream;
using juce::var;
using juce::JSON;
struct Frame{float l,r;};
using Audio=std::vector<Frame>;
void check(bool ok,const char* why){
    if(!ok){hold=false;throw std::runtime_error(why);}
}
var decode(const std::string& src){return JSON::parse(juce::String::fromUTF8(src.c_str()));}
std::string encode(const var& v){return JSON::toString(v,true,17).toStdString();}
enum Part{pedal,stop,local,panic,recall,tail,restart,reroute,idle};
struct Scene {Part part;const char* name;int leadIn=0;};
const Scene scenes[]={{pedal,"pedal"},{stop,"stop"},{local,"local"},{panic,"panic"},
                      {recall,"recall"},{tail,"tail",1100},{restart,"restart"},
                      {reroute,"reroute"},{idle,"idle"}};

struct Test {
    std::unique_ptr<S> stream;
    rack::direct::Select routes;
    std::string patch;
    int rate,delay=0;
    Test(const char* root,const char* input,int hz):
        stream(std::make_unique<S>(root,rack::Ensemble::Scheduling::serial)),
        routes(stream->patch()),rate(hz){
        auto d=decode(rack::Machine::read(input));
        check(d["nodes"].size()==29&&d["edges"].size()==28&&d["listen"].toString()=="n29","fixture");
        auto& a=*d["nodes"].getArray();auto& b=*d["edges"].getArray();
        for(int j=a.size();j-->0;)if(a[j]["key"].toString()!="n14"&&a[j]["key"].toString()!="n29")a.remove(j);
        for(int j=b.size();j-->0;)if(b[j]["from"].toString()!="n14")b.remove(j);
        check(a.size()==2&&a[0]["p"]["id"].toString()=="yarns"&&bool(a[0]["p"]["yarns"]["enabled"])&&
              a[1]["p"]["id"].toString()=="inflection"&&b.size()==1&&b[0]["to"].toString()=="n29","wrong modules");
        patch=encode(d);
        delay=stream->prepare(rate,127,true);
    }
    int frame(int ms)const{return (ms*rate+999)/1000;}
    Audio render(Scene scene,const char* mode,bool live){
        auto d=decode(patch);
        auto& s=*stream;
        check(s.prepare(rate,127,true)==delay,"latency shifted");
        auto prop=[&](const char* n,const var& value){d.getDynamicObject()->setProperty(n,value);};
        prop("midi",mode);
        if(scene.part==reroute)prop("running",true);
        bool declined=false;
        auto send=[&](bool reset,bool wait=false){
            auto text=encode(d);
            rack::direct::Profile profile;
            if(live&&(!routes.compile(d,profile)||profile.network.count!=1||
                     !profile.network.keys[14]||!profile.network.keys[5])){declined=true;return;}
            s.apply(text,text,reset,{},wait,live?&profile:nullptr);
        };
        send(true,true);
        if(declined)return {};
        check(s.status().empty(),"initial restore");
        const int first=frame(scene.leadIn),stopAt=frame(scene.leadIn+250);
        Audio result(stopAt+delay+frame(75));
        bool host=scene.part==pedal||scene.part==recall||scene.part==panic;
        std::string saved;
        auto run=[&](bool on){prop("running",on);send(false);};
        auto route=[&](bool alternate){
            if(std::string(mode)=="off")return;
            prop("midi",alternate?(std::string(mode)=="auto"?"n14":"auto"):mode);
            send(false);
        };
        auto msg=[&](int x,int y,int z){s.event(x,y,z);};
        auto on=[&](int n){msg(144,n,102);};
        auto off=[&](int n){msg(128,n,0);};
        auto cc=[&](int n,int v=0){msg(176,n,v);};
        auto bend=[&](int v){msg(224,v&127,v>>7);};
        int next=0;
        for(int i=0;i<int(result.size());++i){
            if(i==first&&live){
                s.finishOfflineBlock();check(s.status().empty(),"prefix");
                hold=true;s.snapshot();
                for(int k=0;k<5000&&!parked;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
                check(parked,"worker did not park");
            }
            if(i==stopAt){
                if(live){check(parked,"worker escaped");hold=false;}
                s.finishOfflineBlock();
                const auto missed=s.misses();auto status=s.status();
                check(live?(missed&&status.find("overrun")!=std::string::npos):(!missed&&status.empty()),"worker pause");
            }
            if(i==frame(next)){
                const int t=next++;
                switch(scene.part){
                case pedal:
                    if(t==0){cc(64,127);bend(15623);on(69);}
                    if(t==12)off(69);
                    if(t==22)on(83);
                    if(t==27)bend(80);
                    if(t==40)cc(121);             // remove sustained 69, retain held 83
                    if(t==54)off(83);
                    if(t==63){on(91);cc(123);}
                    if(t==82){cc(123);on(78);}
                    if(t==101){cc(64,127);off(78);}
                    if(t==118)cc(121);
                    if(t==129){on(64);bend(16383);}
                    if(t==150){msg(177,121,0);msg(177,123,0);}
                    if(t==174)off(64);
                    break;
                case stop:
                    if(t==0){cc(64,127);bend(15201);} // parked with no keys
                    if(t==15)cc(121);
                    if(t==24)on(81);
                    if(t==38)off(81);
                    if(t==48)host=true;              // no held keys, internal clock resumes
                    if(t==69)host=false;
                    if(t==75)cc(120);
                    if(t==82){bend(61);on(33);cc(120);}
                    if(t==107){on(63);cc(64,127);off(63);}
                    if(t==120)host=true;
                    if(t==145)cc(121);
                    if(t==166)host=false;
                    if(t==202)host=true;
                    break;
                case local:
                    if(t==0)run(true);
                    if(t==11)on(84);
                    if(t==20)run(false);             // note stays held
                    if(t==41)off(84);
                    if(t==60)run(true);
                    if(t==80){host=true;run(false);}
                    if(t==99)host=false;
                    if(t==110){cc(64,127);bend(0);}
                    if(t==116){on(70);off(70);}
                    if(t==137)cc(121);
                    if(t==160){run(true);on(73);}
                    if(t==197){off(73);run(false);}
                    if(t==211)run(true);
                    break;
                case panic:
                    if(t==0)on(72);
                    if(t==20){for(int k=0;k<63;++k)bend(210*k);on(90);} // exact capacity
                    if(t==43){cc(64,127);off(72);off(90);}
                    if(t==54)for(int k=0;k<65;++k)msg(144+(k%16),30+k,113);
                    if(t==63)on(45);
                    if(t==79)off(45);
                    if(t==95)for(int k=0;k<65;++k)cc(64,127);
                    if(t==120){on(61);cc(123);on(84);}
                    if(t==152){cc(120);on(81);}
                    if(t==174){off(81);cc(121);}
                    if(t==199)on(50);
                    break;
                case recall:
                    if(t==0){on(70);cc(64,127);}
                    if(t==11){prop("view","imprint");prop("volume",.415);send(false);}
                    if(t==28){saved=s.patch();check(!saved.empty()&&decode(saved)["view"].toString()=="imprint","snapshot");}
                    if(t==44){off(70);bend(14000);prop("volume",.625);send(false);}
                    if(t==70){on(75);d=decode(saved);send(true);on(61);}
                    if(t==99)off(61);
                    if(t==130){d=decode(saved);send(true);}
                    if(t==186)on(89);
                    if(t==198)off(89);
                    break;
                case tail:
                    if(t==0)on(83);
                    if(t==18)off(83);
                    if(t==1250)bend(16383);
                    if(t==1275)host=true;
                    if(t==1296)on(60);
                    if(t==1320)off(60);
                    break;
                case restart:
                    if(t==0){on(81);off(81);}
                    if(t==28){bend(14);cc(120);}
                    if(t==39){on(36);cc(123);}
                    if(t==50)host=true;
                    if(t==102){host=false;cc(120);}
                    if(t==131){cc(64,127);on(62);off(62);}
                    if(t==146){cc(121);on(83);off(83);}
                    if(t==160)run(true);
                    if(t==194){host=true;run(false);}
                    break;
                case reroute:
                    if(t==0)on(68);
                    if(t==19){bend(14000);route(true);cc(64,127);off(68);}
                    if(t==44){on(87);route(false);off(87);}
                    if(t==67){cc(121);route(true);on(58);}
                    if(t==81){saved=s.patch();run(false);}
                    if(t==98){off(58);route(false);}
                    if(t==136){d=decode(saved);send(true);}
                    if(t==155){route(false);on(77);route(true);}
                    if(t==183){route(false);off(77);}
                    break;
                case idle:
                    // 768 pending inputs while the clock is stopped.
                    if(t<12)for(int j=0;j<64;++j)bend((t*64+j)*19);
                    if(t==23)on(70);
                    if(t==39){cc(64,127);off(70);}
                    if(t==64)cc(121);
                    if(t==83)host=true;
                    if(t==101){host=false;cc(120);}
                    if(t==125){on(51);msg(144,51,0);}
                    if(t==154)run(true);
                    if(t==197)on(93);
                    break;
                }
                if(t==scene.leadIn+268){host=true;on(92);}
                if(t==scene.leadIn+300){bend(8192);off(92);}
                check(!declined,"edit rejected");
            }
            auto& x=result[i];
            s.sample(x.l,x.r,110.f,host,!live||i<first||i>=stopAt);
            check(std::isfinite(x.l)&&std::isfinite(x.r),"nonfinite");
        }
        s.finishOfflineBlock();check(s.status().empty(),"drain");
        return result;
    }
    int compare(Scene c,const char* name,const Audio& base,const Audio& actual){
        if(actual.empty()){std::printf("%d %s %s DECLINED\n",rate,c.name,name);return 40;}
        check(base.size()==actual.size(),"length");
        int first=-1,live=0,out=0,active=0,tailCount=0,tailSilent=0;
        int stopAt=frame(c.leadIn+250)+delay;
        for(int i=0;i<int(base.size());++i){
            if(base[i].l||base[i].r){
                if(i>=frame(c.leadIn)+delay&&i<stopAt)++active;
                if(i>=stopAt)++tailCount;
                if(c.part==tail&&i>=frame(1222)+delay&&i<frame(1270)+delay)++tailSilent;
            }
            if(base[i].l!=actual[i].l||base[i].r!=actual[i].r){
                if(first<0)first=i;
                if(i<stopAt)++live;else ++out;
            }
        }
        std::printf("%d %s %s liveDiff=%d bounceDiff=%d first=%d sourceMs=%.3f active=%d/%d tailLeak=%d\n",
            rate,c.name,name,live,out,first,first<0?-1.:(first-delay)*1000./rate,active,tailCount,tailSilent);
        return live||out||!active||!tailCount||tailSilent;
    }
};
}
int main(int argc,char** argv){
    if(argc<3||argc>6)return 2;
    std::setvbuf(stdout,nullptr,_IOLBF,0);
    const std::string which=argc>=5?argv[4]:"all",mode=argc>=6?argv[5]:"both";
    try{
        Test test(argv[1],argv[2],argc>=4?std::stoi(argv[3]):48000);
        int rc=0,seen=0;
        for(auto c:scenes){
            if(which!="all"&&which!=c.name)continue;
            auto ref=test.render(c,mode=="off"?"off":"auto",false);
            if(mode=="both"||mode=="reference")rc|=test.compare(c,"ref-n14",ref,test.render(c,"n14",false));
            if(mode=="reference"){++seen;continue;}
            for(auto m:{"auto","n14","off"})if((mode=="both"&&std::string(m)!="off")||mode==m){
                ++seen;
                rc|=test.compare(c,m,ref,test.render(c,m,true));
            }
        }
        return seen?rc:2;
    }catch(const std::exception& e){std::fprintf(stderr,"%s\n",e.what());return 3;}
}
