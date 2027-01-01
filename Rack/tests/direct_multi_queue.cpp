// SPDX-License-Identifier: AGPL-3.0-only
// queue <resources> <test-29-active.json> [bend|cc] [messages] [fresh|paused]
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
    struct Event{unsigned char status,a,b;unsigned edit=1;};
    struct Result{Audio audio;int rejected=-1,disc=-1,active=0;unsigned offered=0;};
    Result render(int n,bool stopped,bool cc,bool live){
        auto& s=*stream;
        auto doc=decode(patch);doc.getDynamicObject()->setProperty("midi","auto");
        auto text=encode(doc);
        rack::direct::Profile profile;
        check(routes.compile(doc,profile)&&profile.network.count==1&&profile.network.keys[14]&&
              profile.network.keys[5],"graph declined");
        check(s.prepare(rate,127,true)==delay,"delay changed");
        s.apply(text,text,true,{},true,live?&profile:nullptr);
        check(s.status().empty(),"restore");
        // An independent playback instance observes identical packets. It exposes
        // the retirement tick without modifying the host or graph implementation.
        std::unique_ptr<rack::direct::Playback> watch;
        if(live){
            watch=std::make_unique<rack::direct::Playback>();
            watch->post(&profile,0,1,1);
            hold=true;s.snapshot();
            for(int j=0;j<5000&&!parked;++j)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            check(parked,"worker failed to stop");
        }
        constexpr int liveMs=125;
        const int stop=liveMs*48,start=stopped?26:0;
        Result result;
        result.audio.resize(stop+delay+48*65);
        for(int i=0;i<int(result.audio.size());++i){
            if(i==stop){
                if(live){check(parked,"worker escaped");hold=false;}
                s.finishOfflineBlock();
                auto status=s.status();
                check(live?status.find("overrun")!=std::string::npos:status.empty(),"worker status");
            }
            const int t=i/48;
            bool host=(stopped&&t<16)||t>=99;
            if(i%48==0){
                Event batch[64]{};
                unsigned sent=0;
                auto msg=[&](unsigned char status,unsigned char a,unsigned char b){
                    check(sent<64,"bad packet");
                    batch[sent++]={status,a,b,1};
                    s.event(status,a,b);
                };
                if(t>=start&&int(result.offered)<n){
                    for(int j=0;j<64&&int(result.offered)<n;++j){
                        const int k=result.offered++;
                        if(k==n-1)msg(144,91,120);
                        else if(cc)msg(176,1,k%128);
                        else msg(224,(k*37)&127,(k*19)&127);
                    }
                }else if(t==75)msg(128,91,0);
                else if(t==110)msg(144,63,97);
                else if(t==144)msg(128,63,0);
                if(live){
                    watch->render<true>(t,t,batch,sent,false,110.f,host,1,i>=stop,1);
                    if(result.rejected<0&&!watch->owns(t))result.rejected=t;
                    if(result.disc<0&&watch->disconnected)result.disc=t;
                }
            }
            auto& x=result.audio[i];
            s.sample(x.l,x.r,110.f,host,!live||i>=stop);
            check(std::isfinite(x.l)&&std::isfinite(x.r),"nonfinite");
            if(i>=delay+48*(start+35)&&i<delay+48*74&&(x.l||x.r))++result.active;
        }
        check(result.offered==unsigned(n),"event count");
        s.finishOfflineBlock();check(s.status().empty(),"worker drain");
        return result;
    }
    int compare(int n,bool stopped,bool cc){
        const auto base=render(n,stopped,cc,false),live=render(n,stopped,cc,true);
        int direct=0,bounce=0,first=-1;
        for(int i=0;i<int(base.audio.size());++i){
            auto& a=base.audio[i];auto& b=live.audio[i];
            if(a.l!=b.l||a.r!=b.r){
                if(first<0)first=i;
                if(i<delay+48*125)++direct;else ++bounce;
            }
        }
        std::printf("type=%s state=%s events=%d declinedAt=%d disconnectedAt=%d liveDiff=%d bounceDiff=%d first=%d sourceMs=%.3f refActive=%d directActive=%d\n",
                    cc?"cc":"bend",stopped?"paused":"fresh",n,live.rejected,live.disc,direct,bounce,first,
                    first<0?-1.:(first-delay)/48.,base.active,live.active);
        return (live.rejected>=0?40:0)|(direct||bounce||!base.active);
    }
};
}
int main(int argc,char** argv){
    if(argc<3||argc>6)return 2;
    std::setvbuf(stdout,nullptr,_IOLBF,0);
    try{
        const std::string which=argc>=4?argv[3]:"bend",phase=argc>=6?argv[5]:"all";
        if(which!="cc"&&which!="bend")return 2;
        const int count=argc>=5?std::stoi(argv[4]):0;
        Test test(argv[1],argv[2],48000);
        int rc=0,seen=0;
        for(int n:{511,512,513,514,1014,1015,1016,1017,1024,1025,1026,1027,2049,2050}){
            if(count&&count!=n)continue;
            for(bool stop:{false,true}){
                if(phase!="all"&&phase!=(stop?"paused":"fresh"))continue;
                rc|=test.compare(n,stop,which=="cc");++seen;
            }
        }
        return seen?rc:2;
    }catch(const std::exception& e){std::fprintf(stderr,"%s\n",e.what());return 3;}
}
