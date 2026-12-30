// D’APRÈS • Facet / Alloy, numeric tests. MIT.
#include "Voices.h"
#include "stmlib/utils/random.h"
#include <cstdint>
#include <cstdlib>
#include <cmath>
#include <cstdio>
#include <new>
#include <limits>
#include <algorithm>
#include <cstring>
#include <array>

namespace {
bool measuring=false;
int news=0;
void check(bool pass,const char* label,int kind=0,int mode=0) {
    if(!pass){std::fprintf(stderr,"FAIL %d/%d %s\n",kind,mode,label);std::exit(1);}
}
using dapres::Voices;
struct Out{float l=0,r=0;bool silent() const{return l==0&&r==0;}};
Out tick(Voices& v) {
    Out o;v.tick(o.l,o.r);
    check(std::isfinite(o.l)&&std::isfinite(o.r)&&std::abs(o.l)<=.58f&&std::abs(o.r)<=.58f,"finite bounded output");
    return o;
}
void defaults(Voices& v,int kind,int model){
    if(kind==1)v.set(model,.34f,.46f,.38f,.65f,.45f);
    else v.set(model,.43f,.51f,.55f,.24f,.25f);
}
int nmodels(int kind){return kind==1?24:48;}
void test(int kind) {
    Voices v(kind),w(kind),other(3-kind);
    stmlib::Random::Seed(0x12345678u);
    measuring=true;
    for(int mode=0;mode<nmodels(kind);++mode) {
        v.reset();w.reset();
        defaults(v,kind,mode);defaults(w,kind,mode);
        for(int i=0;i<500;++i)check(tick(v).silent()&&tick(w).silent(),"idle",kind,mode);
        v.noteOn(57,.87f);w.noteOn(57,.87f);
        float peak=0;double e=0;
        for(int i=0;i<48000;++i){
            auto a=tick(v);
            if(i%4811==0){other.reset();defaults(other,3-kind,i%nmodels(3-kind));other.noteOn(61,.91f);}
            tick(other);
            auto b=tick(w);
            check(a.l==b.l&&a.r==b.r,"instance independence",kind,mode);
            if(kind==2)check(a.l==a.r,"stereo mono match",kind,mode);
            peak=std::max(peak,std::max(std::abs(a.l),std::abs(a.r)));
            e+=a.l*a.l+a.r*a.r;
        }
        std::printf("%d %02d  peak %.7f RMS %.7f\n",kind,mode,peak,std::sqrt(e/96000));std::fflush(stdout);
        check(peak>.0002,"silent model",kind,mode);
        v.noteOff(57);
        for(int i=0;i<11000;++i)tick(v);
        check(tick(v).silent(),"held after release",kind,mode);
    }
    const int initial=kind==1?12:14;
    defaults(v,kind,initial);defaults(w,kind,initial);
    v.reset();w.reset();v.noteOn(64,.8f);w.noteOn(52,.8f);w.bend(12.f);
    for(int i=0;i<4800;++i) {
        const auto a=tick(v),b=tick(w);check(a.l==b.l&&a.r==b.r,"pitch bend",kind);
    }
    v.reset();w.reset();v.noteOn(60,1.f);w.noteOn(60,.2f);
    double hard=0,soft=0;
    for(int i=0;i<4800;++i){auto a=tick(v),b=tick(w);hard+=a.l*a.l+a.r*a.r;soft+=b.l*b.l+b.r*b.r;}
    check(hard>soft*5&&soft>0,"velocity",kind);
    v.reset();w.reset();
    for(int i=0;i<4;++i)v.noteOn(64,.1f);
    w.noteOn(64,.1f);
    hard=soft=0;
    for(int i=0;i<4800;++i){auto a=tick(v),b=tick(w);hard+=a.l*a.l+a.r*a.r;soft+=b.l*b.l+b.r*b.r;}
    check(hard>soft*1.3,"polyphony",kind);
    v.reset();v.noteOn(-1,1.f);v.noteOn(0,0.f);v.noteOn(128,1.f);v.noteOn(64,NAN);
    check(tick(v).silent(),"reset or invalid notes");
    v.bend(NAN);v.set(-4,NAN,INFINITY,0,-1,2);v.noteOn(68,.1f);
    for(int k=0;k<nmodels(kind)*16;++k){
        const int model=k%nmodels(kind),j=k/nmodels(kind);
        v.set(model,j&1,(j>>1)&1,(j>>2)&1,(j>>3)&1,j&1);
        v.bend(j%2?-96.f:96.f);
        v.noteOn(j%2?0:127,1.f);
        for(int n=0;n<1200;++n)tick(v);
    }
    // Exercise the shared model DSP when controls change during held notes.
    uint32_t seed=1293211;
    auto rnd=[&]() {seed=seed*1664525u+1013904223u;return float(seed>>8)/16777215.f;};
    for(int model=0;model<nmodels(kind);++model){
        v.reset();defaults(v,kind,model);
        for(int b=0;b<500;++b){
            if(b%79==0)v.noteOn((int(rnd()*128))&127,.85f);
            v.set(model,rnd(),rnd(),rnd(),rnd(),rnd());
            v.bend(192*rnd()-96);
            for(int j=0;j<24;++j) tick(v);
        }
    }
    check(stmlib::Random::state()==0x12345678u,"random state restored");
    measuring=false;
    check(news==0,"allocation in realtime");
    std::printf("PASS kind %d: %d models, onset and release, bend, velocity, four lanes, mixed instances, bounds, random isolation, operator new count %d\n",kind,nmodels(kind),news);
}
}
void* operator new(std::size_t n){if(measuring)++news;if(auto* p=std::malloc(n?n:1))return p;throw std::bad_alloc();}
void* operator new[](std::size_t n){return ::operator new(n);}
void operator delete(void* p) noexcept {std::free(p);}
void operator delete[](void* p) noexcept {std::free(p);}
void operator delete(void* p,std::size_t) noexcept {std::free(p);}
void operator delete[](void* p,std::size_t) noexcept {std::free(p);}
int main(){test(1);test(2);}
