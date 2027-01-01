// SPDX-License-Identifier: AGPL-3.0-only
#include "Machine.h"
#include "direct/Playback.h"
#include <array>
#include <algorithm>
#include <cstring>
#include <cstdio>
#include <cmath>
namespace rack::checks {
struct Note { unsigned status=0,a=0,b=0; };
inline thread_local bool measuring=false;
inline thread_local unsigned allocations=0,frees=0;
struct Watch {
    Watch(){measuring=true;}
    ~Watch(){measuring=false;}
};
inline int continuity(const char* resources){
    Machine original(resources);
    const std::string stock=original.open();
    auto quiet=stock;
    const std::string originalLevel="\"volume\":0.5";
    auto at=quiet.find(originalLevel);
    if(at==std::string::npos)return 3;
    quiet.replace(at,originalLevel.size(),"\"volume\":0.375");
    allocations=frees=0;
    direct::Playback live;
    using Audio=std::array<float,96>;
    std::array<Audio,257> history{};
    constexpr int sequence=854;
    unsigned n=0,off=0,zero=0,awake=0,mismatch=0,prior=0,bad=0,missing=0;
    std::array<Note,64> notes{};
    auto reset=[&]{
        original.reset();
        Watch w;
        live.reset();live.reset();
        bad+=live.owns(0)||live.owns(-1);
    };
    auto tick=[&](int t,bool run,unsigned count,bool panic,bool handoff){
        constexpr float bpm=110.f;
        original.io.fill(0);original.io[96]=bpm;original.io[97]=run;
        original.io[98]=float(panic?16:count);original.io[291]=2;
        for(unsigned k=0;k<(panic?16:count);++k){
            const auto e=panic?Note{176+k,120,0}:notes[k];
            original.io[99+3*k]=float(e.status);
            original.io[100+3*k]=float(e.a);
            original.io[101+3*k]=float(e.b);
        }
        original.render();
        Audio& ref=history[t%257];
        std::copy_n(original.io.begin(),96,ref.begin());
        {
            Watch w;
            live.render(unsigned(t),t,notes.data(),count,panic,bpm,run);
        }
        const bool host=live.owns(t);
        if(host==handoff)++missing;
        if(!host)return;
        bad+=live.owns(t+1)||live.owns(t-256);
        ++n;off+=!run;
        for(int i=0;i<48;++i){
            float actual[2]={live.at(48LL*t+i,0),live.at(48LL*t+i,1)};
            if(!std::isfinite(actual[0])||!std::isfinite(actual[1])||
                std::memcmp(actual,ref.data()+2*i,sizeof(actual))){
                if(mismatch<2)std::printf("Current difference at tick %d frame %d\n",t,i);
                ++mismatch;
            }
            if(actual[0]||actual[1])++awake;else ++zero;
        }
        if(t>=216){
            bad+=!live.owns(t-216);
            const auto& delayed=history[(t-216)%257];
            for(int i=0;i<48;++i)for(int ch=0;ch<2;++ch)
                prior+=live.at((t-216)*48LL+i,ch)!=delayed[i*2+ch];
        }
    };
    // Post two edits in advance; the original graph receives each at
    // the exact boundary. Include complete page wrap and held notes.
    direct::Profile base,lower;lower.volume=.375;
    for(int pass=0;pass<3;++pass){
        if(pass)reset();
        for(int t=0;t<sequence;++t){
            unsigned count=0;
            bool panic=false,run=(t>=8&&t<182)||(t>=340&&t<622)||t>=772;
            if(t==365){Watch w;live.post(&lower,390);live.post(&base,610);}
            if(t==390)original.patch(quiet);
            if(t==610)original.patch(stock);
            switch(t){
                case 7:notes[0]={144,54,110};notes[1]={128,54,0};count=2;break;
                case 110:notes[0]={159,71,83};notes[1]={191,64,127};count=2;break;
                case 122:notes[0]={143,71,0};count=1;break;
                case 135:notes[0]={144,60,100};notes[1]={128,60,0};count=2;break;
                case 181:notes[0]={191,64,0};count=1;break;
                case 349:notes[0]={144,69,100};notes[1]={176,123,0};count=2;break;
                case 580:for(unsigned j=0;j<64;j++)notes[j]={144+j/4,43+j,88};count=64;break;
                case 624:panic=true;count=64;break;
                case 775:notes[0]={144,64,124};count=1;break;
            }
            tick(t,run,count,panic,false);
        }
    }
    // A stopped transport may deliver controls and notes. Inactive
    // intervals can avoid copying pristine processors, but a note,
    // its decay or a failed first tick must force the next full reset.
    unsigned restoreDiff=0,restoreBad=0,restoreFrames=0,restoreActive=0;
    {
        direct::Starter candidate,reference;
        const Note pedals[]={{176,64,127},{224,0,90},{176,64,0}};
        const Note on{144,59,100},offNote{128,59,0};
        Audio got{},expected{};
        for(unsigned j=0;j<24;++j){
            auto profile=base;
            profile.volume=.3+j*.02;
            profile.running=j%6==4;
            profile.receive=j%6!=5;
            Watch w;
            candidate.configure(profile);
            reference.configure(profile);
            candidate.reset();
            // Exercise the full processor reset on every reference pass.
            reference.map.reset();reference.strings.reset();reference.buffer.reset();
            reference.reset();
            restoreBad+=candidate.rendered;
            const bool played=(j%6==2||j%6==3||j%6==4);
            for(unsigned t=0;t<96;++t){
                const bool transport=j%6==3&&t<55;
                const Note* e=nullptr;
                if(t==1)e=pedals;
                if(t==2)e=pedals+1;
                if(t==3&&(j%6==2||j%6==5))e=&on;
                if(t==12)e=pedals+2;
                if(t==30)e=&offNote;
                const bool ok=candidate.render(got.data(),e,e?1:0,transport,108.);
                const bool valid=reference.render(expected.data(),e,e?1:0,transport,108.);
                restoreBad+=!ok||!valid;
                restoreDiff+=std::memcmp(got.data(),expected.data(),sizeof(got))!=0;
                for(float v:got){
                    restoreBad+=!std::isfinite(v)||(!played&&v!=0.f);
                    restoreActive+=v!=0.f;
                }
                restoreFrames+=48;
            }
            restoreBad+=candidate.rendered!=played;
        }
    }
    std::printf("restores=24 frames=%u activeSamples=%u differentBlocks=%u stateErrors=%u\n",restoreFrames,restoreActive,restoreDiff,restoreBad);
    unsigned rejected=0;
    { Watch watch;live.render(sequence,sequence,notes.data(),65,false,110,true); }
    rejected+=!live.owns(sequence)&&live.owns(sequence-1);
    reset();
    { Watch watch;live.render(1,1,notes.data(),0,false,110,true); }
    rejected+=!live.owns(0)&&!live.owns(1);
    reset();
    // Force a checked fault on the very first interval. A reset must
    // recover without relying on successful prior output.
    const auto oldDepth=wasm_rt_call_stack_depth;
    wasm_rt_call_stack_depth=WASM_RT_MAX_CALL_STACK_DEPTH;
    { Watch watch;live.render(0,0,notes.data(),0,false,110,true); }
    wasm_rt_call_stack_depth=oldDepth;
    const bool contained=!live.owns(0)&&!live.source.good();
    reset();
    const bool recovered=live.source.good();
    for(int t=0;t<520;++t)tick(t,true,0,false,false);
    live.invalidate();
    unsigned handoff=0;
    for(int t=520;t<528;++t){
        tick(t,true,0,false,true);
        if(!live.owns(t)&&live.owns(519))++handoff;
    }
    unsigned tail=0;
    for(int t=520-216;t<520;++t){
        if(!live.owns(t))++bad;
        for(int i=0;i<48;++i)for(int ch=0;ch<2;++ch)
            tail+=live.at(48LL*t+i,ch)!=history[t%257][i*2+ch];
    }
    // The 129th queued edit must retire direct playback before
    // the next render. A stale profile cannot govern a new tick.
    direct::Playback full;
    unsigned queueOK=0;
    {
        Watch w;
        for(unsigned k=0;k<128;++k)full.post(&base,0);
        queueOK+=!full.changed.load();
        full.post(&lower,0);
        full.render(0,0,notes.data(),0,false,110,true);
        queueOK+=!full.owns(0);
    }
    std::printf("queueChecks=%u/2 edits=6\n",queueOK);
    std::printf("ticks=%u frames=%u hostStopped=%u active=%u zero=%u differences=%u delayedDifferences=%u tailDifferences=%u ownershipErrors=%u missing=%u\n",n,n*48,off,awake,zero,mismatch,prior,tail,bad,missing);
    std::printf("rejected=%u/2 handedOff=%u/8 firstFaultContained=%u firstFaultRecovered=%u\n",
                rejected,handoff,unsigned(contained),unsigned(recovered));
#if defined(RACK_CHECK_ALLOCATIONS)
    std::printf("allocations=%u frees=%u\n",allocations,frees);
#endif
    return restoreBad||restoreDiff||!restoreActive||queueOK!=2||n!=sequence*3+520||!awake||!zero||mismatch||prior||tail||bad||missing||rejected!=2||handoff!=8||!contained||!recovered||allocations||frees;
}
}

#if defined(RACK_CHECK_ALLOCATIONS)
#include <cstdlib>
#include <new>
extern "C" void* __real_malloc(std::size_t);
extern "C" void* __real_calloc(std::size_t,std::size_t);
extern "C" void* __real_realloc(void*,std::size_t);
extern "C" void __real_free(void*);
extern "C" void* __wrap_malloc(std::size_t n){
 if(rack::checks::measuring)++rack::checks::allocations;
 return __real_malloc(n);
}
extern "C" void* __wrap_calloc(std::size_t n,std::size_t k){
 if(rack::checks::measuring)++rack::checks::allocations;
 return __real_calloc(n,k);
}
extern "C" void* __wrap_realloc(void* p,std::size_t n){
 if(rack::checks::measuring)++rack::checks::allocations;
 return __real_realloc(p,n);
}
extern "C" void __wrap_free(void* p){
 if(rack::checks::measuring)++rack::checks::frees;
 __real_free(p);
}
void* operator new(std::size_t n){
 auto p=__wrap_malloc(n?n:1);if(!p)throw std::bad_alloc();return p;
}
void* operator new[](std::size_t n){return ::operator new(n);}
void operator delete(void* p)noexcept{__wrap_free(p);}
void operator delete(void* p,std::size_t)noexcept{__wrap_free(p);}
void operator delete[](void* p)noexcept{__wrap_free(p);}
void operator delete[](void* p,std::size_t)noexcept{__wrap_free(p);}
#endif
int main(int argc,char** argv){return argc!=2?2:rack::checks::continuity(argv[1]);}
