// SPDX-License-Identifier: AGPL-3.0-only
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdio>
#include <locale>
#include <memory>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
#include <atomic>
#include <chrono>
#include <thread>
#include <cstring>
static std::atomic<bool> hold{false},parked{false};
static void gate(const std::atomic<bool>& quit){
    if(!hold)return;
    parked.store(true);
    while(hold&&!quit)std::this_thread::sleep_for(std::chrono::microseconds(90));
    parked.store(false);
}
#define RACK_WORKER_TEST gate
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_WORKER_TEST
#include "direct/expanded/Defaults.h"
using namespace rack::direct;
static std::string read(rack::Machine& m,const std::string& expr){
    JSValueRef error=nullptr;
    auto result=JSEvaluateScript(m.ctx,rack::JSName(expr),nullptr,nullptr,1,&error);
    m.check(error);return m.utf8(m.ctx,result);
}
// Read every source and the destination from the same stock settings
// as the reference graph. The audio I/O buffer would round them to float.
static const auto& stockDials(rack::Machine& m){
    static const auto preset=[&m]{
        decltype(NetworkPlan::dial) values{};
        const auto expr=std::string("(")+networkDefaults+").map(p=>p.v.join(' ')).join(' ')";
        std::istringstream input(read(m,expr));
        input.imbue(std::locale::classic());
        for(auto& row:values)for(double& v:row)
            if(!(input>>v))throw std::runtime_error("Missing stock knob value");
        input>>std::ws;
        if(!input.eof())throw std::runtime_error("Extra stock knob value");
        return values;
    }();
    return preset;
}
// Use nonconsecutive identifiers. The outgoing cables are stored in
// reverse order, the sources play in lexical order and the score is last.
static std::string fixture(rack::Machine& m,Profile& route,int mask,int edit){
    auto& p=route.network;
    p={};
    const int ids[]={10,4,19,7,12};
    const double amount[]={.04,-1.,.375,1.,0.,-.75};
    for(unsigned k:{0u,4u,2u,1u,3u})if(mask&(1<<k)){
        p.keys[k]=ids[k]+(ids[k]<10?10:100);
        p.order[p.count++]=k;
        p.amount[k]=amount[(k+edit)%6];
    }
    p.keys[5]=123;
    route.running=edit%3==0;
    route.sync=edit%4!=2;
    route.volume=edit%7==3?0.:.5;
    auto prefix=std::string("(()=>{const a=")+networkDefaults+
        ",keys=['n10','n4','n19','n7','n12','n23'],mask="+std::to_string(mask)+
        ",edit="+std::to_string(edit)+R"JS(,amount=[.04,-1,.375,1,0,-.75];
        let nodes=[],edges=[];
        for(let k=5;k>=0;--k)if(k===5||(mask&(1<<k))){
            if(edit&&k!==5)for(let j=0;j<5;j++)a[k].v[j]=((17*edit+7*k+13*j)%33)/32
            nodes.push({key:keys[k],p:a[k]})
            if(k!==5)edges.push({id:'w'+k,from:keys[k],out:'0',to:keys[5],input:'pitch',amount:amount[(k+edit)%6]})
        }
        for(let k=0;k<5;k++)globalThis.audioIO.set(a[k].v,100+5*k)
        return JSON.stringify({version:1,view:edit%2?'hardware':'imprint',nodes,edges,listen:keys[5],
            volume:.5,muted:edit%7===3,sync:edit%4!==2,midi:'off',running:edit%3===0})
    })())JS";
    const auto text=read(m,prefix);
    p.dial=stockDials(m);
    if(edit)for(int k=0;k<5;k++)for(int i=0;i<5;i++)p.dial[k][i]=m.io[100+k*5+i];
    return text;
}
static int controls(const char* resources){
    rack::Machine original(resources);original.open();
    auto direct=std::make_unique<Network>();
    int frames=0,nonzero=0,differences=0,edits=0;
    for(int mask=1;mask<=31;++mask){
        Profile route{};
        original.reset();direct->reset();
        for(int edit=0;edit<8;++edit){
            auto json=fixture(original,route,mask,edit);
            original.patch(json);++edits;
            for(int j=0;j<54;++j){
                float bpm=j<23?110.f:edit%2?123.625f:0.f;
                const bool play=j<45;
                original.io.fill(0);original.io[96]=bpm;original.io[97]=play;original.io[291]=2;
                original.render();
                float stereo[96];
                if(!direct->render(route.network,stereo,route.running||play,route.sync?bpm:0.,route.volume))return 3;
                for(int k=0;k<96;k+=2){
                    if(stereo[k]!=0||stereo[k+1]!=0)++nonzero;
                    if(!std::isfinite(stereo[k]+stereo[k+1]))return 4;
                    if(stereo[k]!=original.io[k]||stereo[k+1]!=original.io[k+1]){
                        if(!differences)std::printf("first mask=%d edit=%d t=%d i=%d %.13g %.13g\n",mask,edit,j,k,stereo[k],original.io[k]);
                        ++differences;
                    }
                }
                frames+=48;
            }
            if(differences)std::printf("mask=%d edit=%d diff=%d\n",mask,edit,differences);
        }
        if(differences)return 5;
    }
    std::printf("layouts=31 settings=%d frames=%d nonzero=%d differences=%d\n",edits,frames,nonzero,differences);
    return differences||!nonzero;
}
// Render every first socket into the same pitch bus. Compare to the
// independent serial graph including a stop, two reloads and cable edits.
static std::string pitchScene(rack::Machine& m,Profile& route,unsigned count,int edit){
    const auto code=std::string("(()=>{const a=")+networkDefaults+
        ",total="+std::to_string(count)+",edit="+std::to_string(edit)+R"JS(;
        const nodes=[{key:"n29",p:a[5]}],edges=[];
        for(let i=1;i<=total;i++){
            const k=i<6?i-1:i;
            nodes.push({key:"n"+i,p:a[k]});
            edges.unshift({id:"w"+i,from:"n"+i,out:"0",to:"n29",input:"pitch",
                amount:edit?((i*edit)%5-2)/16:.04});
        }
        return JSON.stringify({version:1,view:"hardware",nodes,edges,listen:"n29",
            volume:.5,muted:false,sync:true,midi:"off",running:false})
    })())JS";
    auto text=read(m,code);
    auto& p=route.network;p={};
    p.dial=stockDials(m);
    p.keys[5]=129;
    p.count=count;
    for(unsigned i=1;i<=count;i++){
        unsigned k=i<6?i-1:i;
        p.keys[k]=i+(i<10?10:100);
        p.amount[k]=edit?(int(i*edit%5)-2)/16.:.04;
        p.order[i-1]=k;
    }
    std::sort(p.order.begin(),p.order.begin()+count,[](unsigned a,unsigned b){
        return std::to_string(a<5?a+1:a)<std::to_string(b<5?b+1:b);
    });
    route.running=false;route.sync=true;route.volume=.5;
    return text;
}
static int checkWideRack(const char* resources){
    rack::Machine source(resources);source.open();
    auto voice=std::make_unique<Network>();
    Profile p{};
    for(unsigned total:{28u,11u,17u,23u,28u}){
        int differences=0,active=0;
        const unsigned ticks=total==28?1900:310;
        auto text=pitchScene(source,p,total,0);
        source.patch(text);source.reset();voice->reset();
        for(unsigned i=0;i<ticks;++i){
            if(i==134||i==831)source.patch(pitchScene(source,p,total,i==134?1:2));
            float bpm=i<102?110.f:i<788?132.625f:i<1500?0.f:108.25f;
            bool play=i<226||i>253;
            source.io.fill(0);source.io[96]=bpm;source.io[97]=play;source.io[291]=2;
            source.render();
            float out[96];
            if(!voice->render(p.network,out,play,bpm,.5))return 21;
            for(int k=0;k<96;k+=2){
                if(!std::isfinite(out[k]+out[k+1]))return 22;
                if(out[k]||out[k+1])++active;
                if(out[k]!=source.io[k]||out[k+1]!=source.io[k+1]){
                    if(!differences)std::printf("first t=%u k=%d got=%.12g expected=%.12g\n",i,k,out[k],source.io[k]);
                    ++differences;
                }
            }
        }
        std::printf("modules=%u frames=%u active=%d diff=%d\n",total+1,ticks*48,active,differences);
        std::fflush(stdout);
        if(!active||differences)return 23;
    }
    return 0;
}
static std::string sparseScene(rack::Machine& m,Profile& route,unsigned count,int edit){
    const auto code=std::string("(()=>{const a=")+networkDefaults+
        ",total="+std::to_string(count)+",edit="+std::to_string(edit)+R"JS(;
        const nodes=[{key:"n29",p:a[5]}],edges=[];
        for(let i=19;i<=28;i++)if(total&(1<<(i-19))){
            const k=i<6?i-1:i;
            nodes.push({key:"n"+i,p:a[k]});
            edges.unshift({id:"w"+i,from:"n"+i,out:"0",to:"n29",input:"pitch",
                amount:edit?((i*edit)%5-2)/16:.04});
        }
        return JSON.stringify({version:1,view:"hardware",nodes,edges,listen:"n29",
            volume:.5,muted:false,sync:true,midi:"off",running:false})
    })())JS";
    auto text=read(m,code);
    auto& p=route.network;p={};
    p.dial=stockDials(m);
    p.keys[5]=129;
    for(unsigned i=19;i<=28;i++)if(count&(1u<<(i-19))){
        p.keys[i]=i+100;
        p.amount[i]=edit?(int(i*edit%5)-2)/16.:.04;
        p.order[p.count++]=i;
    }
    route.running=false;route.sync=true;route.volume=.5;
    return text;
}
static int checkSparse(const char* resources){
    rack::Machine source(resources);source.open();
    auto voice=std::make_unique<Network>();
    Profile p{};
    for(unsigned total:{1023u,512u,1u,2u,4u,8u,16u,32u,64u,128u,256u,17u,98u,510u,255u,513u,993u,1023u}){
        int differences=0,active=0;
        const unsigned ticks=total==1023?1200:420;
        auto text=sparseScene(source,p,total,0);
        source.patch(text);source.reset();voice->reset();
        for(unsigned i=0;i<ticks;++i){
            if(i==134||i==831)source.patch(sparseScene(source,p,total,i==134?1:2));
            float bpm=i<102?110.f:i<788?132.625f:i<1500?0.f:108.25f;
            bool play=i<226||i>253;
            source.io.fill(0);source.io[96]=bpm;source.io[97]=play;source.io[291]=2;
            source.render();
            float out[96];
            if(!voice->render(p.network,out,play,bpm,.5))return 21;
            for(int k=0;k<96;k+=2){
                if(!std::isfinite(out[k]+out[k+1]))return 22;
                if(out[k]||out[k+1])++active;
                if(out[k]!=source.io[k]||out[k+1]!=source.io[k+1]){
                    if(!differences)std::printf("first t=%u k=%d got=%.12g expected=%.12g\n",i,k,out[k],source.io[k]);
                    ++differences;
                }
            }
        }
        std::printf("mask=%u frames=%u active=%d diff=%d\n",total,ticks*48,active,differences);
        std::fflush(stdout);
        if(!active||differences)return 23;
    }
    return 0;
}
static int stalled(const char* resources,int rate,int block,bool wait,bool full=false){
    std::vector<float> ref;
    int differences=0,live=0,active=0;
    unsigned late=0;
    const int prefix=rate*508/1000;
    for(int trial=0;trial<2;trial++){
        rack::Machine make(resources);
        make.open();
        auto s=std::make_unique<rack::Stream>(resources);
        const int latency=s->prepare(rate,block,true);
        const int length=prefix+latency+rate*130/1000;
        if(!trial)ref.resize(2*length);
        Profile p;
        auto stock=full?pitchScene(make,p,28,0):fixture(make,p,31,0);
        s->apply(stock,stock,true,{},!trial||wait,trial?&p:nullptr);
        if(!s->status().empty())return 10;
        if(trial){
            hold=true;s->snapshot();
            for(int i=0;i<5000&&!parked;i++)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            if(!parked)return 11;
        }
        for(int i=0;i<length;++i){
            if(i==rate/5||i==rate/3){
                const int edit=i==rate/5?1:2;
                auto scene=full?pitchScene(make,p,28,edit):fixture(make,p,31,edit);
                s->apply(scene,scene,false,{},false,trial?&p:nullptr);
            }
            if(i==prefix&&trial){
                if(!parked)return 12;
                late=s->misses();hold=false;
            }
            if(i==33)s->event(144,58,113);
            if(i==rate/4)s->event(128,58,0);
            float l,r;
            s->sample(l,r,i<rate/3?104:127.25f,true,!trial||i>=prefix);
            if(!std::isfinite(l+r))return 13;
            if(!trial){ref[2*i]=l;ref[2*i+1]=r;}
            else{
                if(l||r)++active;
                if(l!=ref[2*i]||r!=ref[2*i+1]){
                    if(i<prefix)++live;
                    if(!differences++)std::printf("rate=%d first=%d now=%.8g ref=%.8g\n",rate,i,l,ref[2*i]);
                }
            }
        }
        s->finishOfflineBlock();
        hold=false;
    }
    std::printf("modules=%d rate=%d block=%d wait=%d paused=508 late=%u frames=%zu active=%d liveDiff=%d totalDiff=%d\n",
                 full?29:6,rate,block,int(wait),late,ref.size()/2,active,live,differences);
    std::fflush(stdout);
    return differences||!active||!late?14:0;
}
// A full recall can reuse a voice key after the contour and the mode
// changed. Its first export must match a fresh load of the same score.
static int scoreRecall(const char* resources){
    rack::Machine make(resources);make.open();
    Profile plan;
    const auto stock=fixture(make,plan,31,0);
    const auto prior=read(make,"(()=>{const s="+stock+
        ";const p=s.nodes.find(n=>n.p.id==='inflection').p;"
        "p.curve.h[0]=.12;p.curve.t[0]=.1;p.mode=1;return JSON.stringify(s)})()");
    std::vector<float> reference;
    int active=0,differences=0;
    for(int pass=0;pass<2;++pass){
        auto s=std::make_unique<rack::Stream>(resources);
        const int latency=s->prepare(48000,127,true);
        if(pass){
            s->apply(prior,prior,true,{},true,nullptr);
            if(!s->status().empty())return 15;
        }
        s->apply(stock,stock,true,{},true,&plan);
        if(!s->status().empty())return 16;
        for(int i=0;i<latency+4800;++i){
            float l,r;s->sample(l,r,110,true,true);
            if(!std::isfinite(l+r))return 17;
            if(i<latency)continue;
            if(!pass){reference.push_back(l);reference.push_back(r);}
            else{
                const int k=2*(i-latency);
                if(l||r)++active;
                if(l!=reference[k]||r!=reference[k+1])++differences;
            }
        }
        s->finishOfflineBlock();
        if(!s->status().empty()||s->misses())return 18;
    }
    std::printf("scoreRecall frames=4800 active=%d differences=%d\n",active,differences);
    return !active||differences?19:0;
}
int main(int argc,char** argv){
    if(argc!=2)return 2;
    int rc=checkSparse(argv[1]);
    rc|=checkWideRack(argv[1]);
    rc|=scoreRecall(argv[1]);
    rc|=stalled(argv[1],48000,1024,true,true);
    for(int rate:{44100,48000,96000})rc|=stalled(argv[1],rate,rate==96000?1024:127,true);
    rc|=stalled(argv[1],48000,127,false);
    return rc|controls(argv[1]);
}
