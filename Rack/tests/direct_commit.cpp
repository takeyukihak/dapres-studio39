// SPDX-License-Identifier: AGPL-3.0-only
#include <iostream>
#include <thread>
#include <functional>
#include <memory>
#include <vector>
#include <stdexcept>
#include <cmath>
static thread_local std::function<void()> inject;
static void beforeCommit(){
    if(inject){
        std::thread host(std::move(inject));
        inject={};
        host.join();
    }
}
static thread_local std::function<void()> afterGraph;
static void afterGraphCommit(){if(afterGraph)afterGraph();}
#define RACK_AFTER_GRAPH_COMMIT afterGraphCommit
#define RACK_BEFORE_COMMIT beforeCommit
#define RACK_INLINE_STARTER 1
#include "Stream.h"
#undef RACK_BEFORE_COMMIT
#undef RACK_AFTER_GRAPH_COMMIT

// The host submits eight complete intervals after the editor has begun a
// recall, but before the profile can be used. Drain old work on both sides
// of the injection. No queue overflow or scheduling load is needed.
using Audio=std::vector<float>;
constexpr int pre=144*48, race=8*48, resumed=180*48, tail=144*48;
constexpr int published=pre+race, transition=published+resumed, end=transition+tail;
enum Mode{reference,live,bounce,fallback};
static Audio take(const char* path,Mode mode,bool overlap){
    const bool serial=mode==reference;
    auto s=std::make_unique<rack::Stream>(path,serial?rack::Ensemble::Scheduling::serial:rack::Ensemble::Scheduling::automatic);
    const auto patch=s->patch();
    const int lead=s->prepare(48000,127,true);
    if(lead<=race)throw std::runtime_error("Insufficient latency for injection");
    rack::direct::Profile plan;
    s->apply(patch,patch,true,{},true,serial?nullptr:&plan);
    Audio audio(2*(lead+end));
    int frame=0;
    auto play=[&](int count){
        for(int i=0;i<count;++i,++frame){
            if(frame==10)s->event(144,53,99);
            if(frame==published+11)s->event(144,69,112);
            if(frame==published+900)s->event(224,0,67);
            if(frame==transition+200)s->event(128,69,0);
            auto* out=audio.data()+2*frame;
            s->sample(out[0],out[1],110,true,serial||(mode==bounce&&frame>=transition));
            if(!std::isfinite(out[0])||!std::isfinite(out[1]))throw std::runtime_error("Invalid sample");
        }
    };
    auto drain=[&]{
        s->finishOfflineBlock();
        if(s->misses()||!s->status().empty())throw std::runtime_error("Unexpected worker error");
    };
    auto run=[&](int target){
        while(frame<target){
            play(std::min(8*48,target-frame));
            drain();
        }
    };
    run(pre);
    if(overlap)inject=[&]{play(race);};
    else run(published);
    s->apply(patch,patch,true,{},true,serial?nullptr:&plan);
    inject={};
    if(frame!=published)throw std::runtime_error("Missing injection");
    drain();
    run(transition);
    if(mode==fallback)s->apply(patch,patch,false,{},false,nullptr);
    run(end+lead);
    return Audio(audio.begin()+2*lead,audio.end());
}
static int compare(const char* label,const Audio& a,const Audio& b,int begin,int stop){
    int active=0,diff=0,first=-1,silent=0;
    for(int i=begin;i<stop;++i){
        if(a[2*i]||a[2*i+1])++active;
        if(a[2*i]!=b[2*i]||a[2*i+1]!=b[2*i+1]){
            if(!diff)first=i-begin;
            ++diff;
            if(!b[2*i]&&!b[2*i+1])++silent;
        }
    }
    std::cout<<label<<" frames="<<stop-begin<<" active="<<active
             <<" different="<<diff<<" silent="<<silent<<" first="<<first<<std::endl;
    return !active||diff;
}
// An accepted interval belongs to the edit that preceded its admission.
// Advance the graph boundary, then let an unsupported edit win before
// direct rendering. Exercise both a queue-empty tick and a pending recall.
static void admissionChecks(){
    using Playback=rack::direct::Playback;
    using Profile=rack::direct::Profile;
    auto require=[](bool ok,const char* reason){if(!ok)throw std::runtime_error(reason);};
    Profile plan;
    const rack::Event note{144,60,110,1};
    auto play=[&](Playback& p,unsigned at,long long tick,unsigned receiver,bool onset=false){
        p.render(at,tick,&note,onset?1u:0u,false,110.f,false,receiver);
    };
    unsigned audible=0;
    for(bool pending:{false,true}){
        auto p=std::make_unique<Playback>();
        auto ref=std::make_unique<Playback>();
        rack::History<1> queue;
        rack::Request q{},taken{};
        constexpr unsigned warm=64,first=~0u-warm;
        p->published.store(Playback::Position{first}<<32);
        queue.startAt(first);
        for(unsigned i=0;i<=warm;++i){
            const auto at=first+i;
            const bool restore=pending&&i==warm;
            if(!i||restore){
                const auto ticket=restore?2u:1u;
                require(p->post(&plan,at,ticket,ticket,true)&&ref->post(&plan,at,ticket,ticket),
                        "Cannot post test recall");
            }
            require(queue.push(q,p.get())&&queue.pop(taken),"History admission");
            if(i==warm){
                require(p->boundary()==0,"Admission did not wrap");
                require(p->post(nullptr,0,0,3,true,restore?2:1),"Graph transition");
                // A later ordinary edit clears the graph flag but must
                // not hide the transition, or move it one tick earlier.
                if(pending)require(p->post(&plan,0,0,4,true,2),"Edit after transition");
            }
            play(*p,at,i,restore?2:1,!i||restore);
            play(*ref,at,i,restore?2:1,!i||restore);
            require(p->live(i)&&ref->live(i),"Next edit stole an admitted interval");
            for(int j=0;j<48;++j)for(int ch=0;ch<2;++ch){
                const auto a=p->at(i*48+j,ch),b=ref->at(i*48+j,ch);
                require(std::isfinite(a)&&a==b,"Admitted audio mismatch");
                if(i==warm&&a!=0)++audible;
            }
        }
        require(queue.push(q,p.get())&&queue.pop(taken),"Graph admission");
        require(p->post(&plan,1,3,5,true),"Following recall");
        play(*p,0,warm+1,2);
        require(!p->owns(warm+1)&&p->live(warm),"Wrong transition interval");
        require(queue.push(q,p.get())&&queue.pop(taken),"Restore admission");
        play(*p,1,warm+2,3,true);
        require(p->live(warm+2)&&p->loaded==3,"Following recall not applied");
    }
    require(audible>0,"Silent admission reference");
    {
        auto p=std::make_unique<Playback>();
        require(p->post(&plan,0,5,1,true),"Initial recall");
        p->configure(0);
        bool previous=false,detached=false;
        inject=[&]{previous=p->midiNotice().recall==5;};
        require(!p->post(nullptr,0,6,2,true),"Pin conflict was accepted");
        p->configure(0);
        require(previous&&p->active&&p->loaded==5&&!p->changed.load(),
                "Failed graph commit affected the live renderer");
        require(p->post(&plan,0,6,2,true),"Reposted recall");
        afterGraph=[&]{
            const auto n=p->midiNotice();
            p->admit();
            play(*p,0,0,7);
            detached=n.recall==7&&n.order==3&&!p->owns(0)&&p->loaded==5&&!p->changed.load();
            p->reset();
            detached=detached&&!p->active;
        };
        require(p->post(nullptr,0,7,3,true),"Graph commit");
        afterGraph={};
        require(detached&&p->changed.load()==1,"Graph commit exposed a stale recall");
        require(p->post(&plan,1,0,4,true,7),"Control after graph commit");
        p->admit();play(*p,1,0,7);
        require(!p->owns(0),"Control reactivated detached renderer");
        require(p->post(&plan,2,8,5,true),"Full restore");
        p->admit();play(*p,2,1,8,true);
        require(p->live(1)&&p->loaded==8,"Full restore did not recover");
    }
    // Deliberately abandon the last accepted request. Neither reset nor
    // either queue rejection may allow its old profile to be reused.
    for(unsigned mode=0;mode<3;++mode){
        auto p=std::make_unique<Playback>();
        require(p->post(&plan,0,9,1,true),"Abandoned recall");
        rack::Request q{};
        if(mode==0){
            p->admit();p->invalidate();p->reset();
        }else if(mode==1){
            rack::History<1> queue;
            require(queue.push(q,p.get()),"Cannot fill history");
            p->invalidate();
            require(!queue.push(q,p.get())&&p->boundary()==1,"History rejection");
        }else{
            auto requests=std::make_unique<rack::Requests>();
            requests->playback=p.get();
            for(unsigned k=0;k<rack::Requests::capacity;++k)
                require(requests->push(q),"Cannot fill requests");
            p->invalidate();
            require(!requests->push(q)&&p->boundary()==rack::Requests::capacity,"Request rejection");
        }
        p->configure(p->boundary()-1);
        require(!p->active&&!p->loaded,"Reused an abandoned admission");
    }
    std::cout<<"admission checks passed, active boundary samples="<<audible<<std::endl;
}

int main(int argc,char**argv){
    if(argc!=2)return 2;
    try{
        admissionChecks();
        int failures=0;
        for(bool overlap:{false,true}){
            std::cout<<"before-post overlap="<<overlap<<std::endl;
            auto ref=take(argv[1],reference,false);
            if(overlap)failures+=compare("serial recall",ref,take(argv[1],reference,true),0,end);
            auto direct=take(argv[1],live,overlap);
            failures+=compare("prior",ref,direct,0,pre);
            failures+=compare("injection",ref,direct,pre,published);
            failures+=compare("after recall",ref,direct,published,transition);
            failures+=compare("continuous direct",ref,direct,transition,end);
            failures+=compare("offline handoff",ref,take(argv[1],bounce,overlap),transition,end);
            failures+=compare("worker handoff",ref,take(argv[1],fallback,overlap),transition,end);
        }
        return failures?1:0;
    }catch(const std::exception& e){std::cerr<<e.what()<<std::endl;return 3;}
}
