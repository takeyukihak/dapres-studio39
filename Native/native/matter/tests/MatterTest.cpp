// D’APRÈS • Matter. Numerical tests.
#include "Matter.h"
#include "stmlib/utils/random.h"
#include "elements/dsp/part.h"
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <cstdint>
#include <cstdio>
#include <new>

namespace {
using dapres::Matter;
bool measuring=false;
int allocations=0;
void check(bool ok,const char* description) {
    if(!ok){std::fprintf(stderr,"FAIL %s\n",description);std::exit(1);}
}
struct Sample {
    float l,r;
    bool operator==(const Sample& v) const {return l==v.l&&r==v.r;}
    bool silent() const {return l==0&&r==0;}
    double energy() const {return double(l)*l+double(r)*r;}
};
Sample next(Matter& s) {
    Sample f{};
    s.tick(f.l,f.r);
    check(std::isfinite(f.l)&&std::isfinite(f.r)&&std::abs(f.l)<=.58f&&std::abs(f.r)<=.58f,"bounds");
    return f;
}
void preset(Matter& s,int mode,float alt=.27f) {
    s.set(mode,.33f,.48f,.71f,.55f,alt);
}
void verify(int mode) {
    Matter s,t,adjacent;
    preset(s,mode);preset(t,mode);
    stmlib::Random::Seed(9871234);
    measuring=true;
    for(int i=0;i<32000;++i)check(next(s).silent(),"silent before first gate");
    s.noteOn(55,1);t.noteOn(55,1);
    double energy=0,stereo=0;
    float peak=0;
    for(int i=0;i<32000;++i) {
        auto f=next(s);
        if(i%3109==0){adjacent.reset();preset(adjacent,(mode+1)%4);adjacent.noteOn(73,.7f);}
        next(adjacent);
        check(f==next(t),"mixed instance isolation");
        energy+=f.energy();
        stereo+=std::abs(f.l-f.r);
        peak=std::max({peak,std::abs(f.l),std::abs(f.r)});
    }
    std::printf("mode %d peak %.7f RMS %.7f stereo sum %.7f\n",mode,peak,std::sqrt(energy/64000),stereo);
    std::fflush(stdout);
    check(energy>1.e-6&&stereo>0,"audible stereo");
    s.noteOff(55);
    double tail=0;
    for(int i=0;i<32000*8;++i)tail+=next(s).energy();
    check(tail>1.e-6&&next(s).silent(),"natural tail");
    s.reset();s.noteOn(55,.25f);
    double soft=0;for(int i=0;i<32000;++i)soft+=next(s).energy();
    std::printf("soft/forte energy %.7f, tail energy %.7f\n",soft/energy,tail);
    std::fflush(stdout);
    check(soft<energy&&soft>0,"velocity");
    s.reset();t.reset();s.noteOn(72,.72f);t.noteOn(60,.72f);t.bend(12);
    for(int i=0;i<4000;++i)check(next(s)==next(t),"pitch bend");
    // The first geometry is 0.33 - 0.4 * 0.27. On the second note compare
    // to a module held at the first geometry. Only the geometry should change.
    s.reset();t.reset();preset(s,mode);
    t.set(mode,.33f-.4f*.27f,.48f,.71f,.55f,0.f);
    s.noteOn(52,.9f);t.noteOn(52,.9f);
    for(int i=0;i<16000;++i)check(next(s)==next(t),"first geometry");
    s.noteOn(52,.9f);t.noteOn(52,.9f);
    double difference=0;
    for(int i=0;i<16000;++i)difference+=std::abs(next(s).l-next(t).l);
    check(difference>.00001,"second geometry");
    s.reset();s.noteOn(-1,.9f);s.noteOn(127,NAN);s.noteOn(128,1);
    check(next(s).silent(),"reset and bad notes");
    s.set(-1,NAN,INFINITY,-1,2,INFINITY);s.bend(NAN);
    s.noteOn(62,1);for(int i=0;i<160;++i)next(s);
    for(int i=0;i<32;++i) {
        s.set(mode,i&1,(i>>1)&1,(i>>2)&1,(i>>3)&1,(i>>4)&1);
        s.noteOn(i%2?127:0,1.f);
        s.bend(i%2?96.f:-96.f);
        for(int k=0;k<1600;++k)next(s);
    }
    uint32_t seed=45179;
    auto noise=[&](){seed=seed*1664525u+1013904223u;return float(seed>>8)/16777215.f;};
    for(int i=0;i<650;++i){
        if(i%97==0)s.noteOn((int(noise()*128))&127,.9f);
        s.set(mode,noise(),noise(),noise(),noise(),noise());
        s.bend(192*noise()-96);
        for(int j=0;j<32;++j)next(s);
    }
    check(stmlib::Random::state()==9871234,"random state");
    measuring=false;
    check(allocations==0,"operator new");
}
}
void* operator new(std::size_t n){if(measuring)++allocations;if(auto* p=std::malloc(n?n:1))return p;throw std::bad_alloc();}
void* operator new[](std::size_t n){return ::operator new(n);}
void operator delete(void* p) noexcept {std::free(p);}
void operator delete[](void* p) noexcept {std::free(p);}
void operator delete(void* p,std::size_t) noexcept {std::free(p);}
void operator delete[](void* p,std::size_t) noexcept {std::free(p);}
int main(){
    check(elements::kSampleRate==32000,"Elements sample rate");
    for(int mode=0;mode<4;++mode)verify(mode);
    std::printf("PASS 4 modes, 32 kHz stereo, idle, gate, 8 s tail, bend, velocity, alternating geometry, multiple instances, RNG, operator new %d, 128 endpoint and 2600 automation settings\n",allocations);
}
