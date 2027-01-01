// SPDX-License-Identifier: AGPL-3.0-only
// direct_multi_onset <resources> <test-29-active.json>
#include <cmath>
#include <cstdio>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#include "direct/Select.h"

namespace {
using S=rack::Stream;
using juce::var;
using juce::JSON;
struct Frame{float l,r;};
using Audio=std::vector<Frame>;
void check(bool ok,const char* why){
    if(!ok)throw std::runtime_error(why);
}
var decode(const std::string& src){return JSON::parse(juce::String::fromUTF8(src.c_str()));}
std::string encode(const var& v){return JSON::toString(v,true,17).toStdString();}
struct Test {
    std::unique_ptr<S> stream;
    rack::direct::Select routes;
    std::string patch;
    int rate,delay=0;
    std::unique_ptr<rack::direct::Playback> mirror=std::make_unique<rack::direct::Playback>();
    unsigned epoch=0;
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
    enum Kind{cc,bend,mixed};
    Audio probe(bool paused,int n,int pitch,Kind kind){
        auto& s=*stream;
        auto doc=decode(patch);doc.getDynamicObject()->setProperty("midi","auto");
        const auto text=encode(doc);
        rack::direct::Profile plan;
        check(routes.compile(doc,plan)&&plan.network.count==1&&plan.network.keys[14]&&plan.network.keys[5],"route");
        check(s.prepare(rate,127,true)==delay,"latency");
        s.apply(text,text,true,{},true,nullptr);
        check(s.status().empty(),"restore");
        auto& m=*mirror;m.reset();++epoch;m.post(&plan,0,epoch,1);
        // After the first clock pulse the internal note occupies the first
        // output. Transpose all four voices to include the one sent to pitch.
        const int voices=paused?4:1,controllers=n-voices;
        const int start=paused?17:0,touch=start+(controllers+63)/64;
        Audio audio((touch+50)*48+delay);
        int sent=0;
        for(int i=0;i<int(audio.size());++i){
            const int t=i/48;
            const bool host=paused&&t<10;
            if(i%48==0){
                Event raw[64]{};
                int count=0;
                auto msg=[&](unsigned char status,unsigned char a,unsigned char b){
                    raw[count++]={status,a,b,1};s.event(status,a,b);
                };
                if(t>=start&&t<touch){
                    for(int j=0;j<64&&sent<controllers;++j,++sent){
                        // Both runs have identical wheel and modulation values.
                        const int ch=kind==mixed&&(sent&2)?15:0;
                        if(kind==cc||(kind==mixed&&!(sent&1)))msg(176+ch,1,0);
                        else msg(224+ch,0,64);
                    }
                }
                if(t==touch){
                    check(sent==controllers,"count");
                    for(int j=0;j<voices;++j)msg(144,pitch-j*5,104);
                }
                m.render<true>(t,t,raw,count,false,110.f,host,epoch,false,1);
                check(m.owns(t)&&m.active&&!m.disconnected,"direct declined");
            }
            auto& out=audio[i];
            s.sample(out.l,out.r,110.f,host,true);
            if(i>=delay){
                const auto j=i-delay;
                if(!std::isfinite(out.l)||!std::isfinite(out.r)||out.l!=m.at(j,0)||out.r!=m.at(j,1)){
                    std::printf("MISMATCH direct vs reference n=%d pitch=%d kind=%d paused=%d sample=%d\n",n,pitch,int(kind),int(paused),j);
                    throw std::runtime_error("direct differs");
                }
            }
        }
        s.finishOfflineBlock();check(s.status().empty(),"drain");
        audio.erase(audio.begin(),audio.begin()+touch*48+delay);
        return audio;
    }
    bool test(bool paused,int n,Kind kind){
        const auto a=probe(paused,n,91,kind),b=probe(paused,n,67,kind);
        int delta=0;
        bool audibleA=false,audibleB=false;
        for(size_t i=0;i<a.size();++i){
            audibleA|=a[i].l||a[i].r;
            audibleB|=b[i].l||b[i].r;
            if(a[i].l!=b[i].l||a[i].r!=b[i].r)++delta;
        }
        const bool ok=delta&&audibleA&&audibleB;
        std::printf("%s state=%s type=%s events=%d pitchResponse=%d/%zu directDiff=0\n",
                    ok?"PASS":"FAIL",paused?"paused":"fresh",kind==cc?"cc":kind==bend?"bend":"mixed",n,delta,a.size());
        return ok;
    }
};
}
int main(int argc,char** argv){
    if(argc!=3)return 2;
    std::setvbuf(stdout,nullptr,_IOLBF,0);
    try{
        Test test(argv[1],argv[2],48000);
        int failed=0;
        for(auto kind:{Test::cc,Test::bend,Test::mixed}){
            for(int n:{1,511,512,513,514,1026,2049})failed+=!test.test(false,n,kind);
            for(int n:{4,1015,1016,1017,1024,1025,1026,2049})failed+=!test.test(true,n,kind);
        }
        std::printf("failed=%d\n",failed);
        return failed?1:0;
    }catch(const std::exception& e){std::fprintf(stderr,"%s\n",e.what());return 3;}
}
