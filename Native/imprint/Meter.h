// D’APRÈS / Imprint · 1 ms observations of the delivered signal.
#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstring>
namespace dapres {
class Meter {
    // One audio producer and one editor consumer. Only the consumer advances
    // read. A full queue drops observations without stalling the instrument.
    static constexpr unsigned capacity=512, mask=capacity-1;
    static_assert(std::atomic<unsigned>::is_always_lock_free);
    static_assert(std::atomic<bool>::is_always_lock_free);
    struct Packet { float q[32],bands[32]; unsigned epoch; bool hasBands; };
    Packet packets[capacity]{};
    alignas(64) std::atomic<unsigned> write{0};
    alignas(64) std::atomic<unsigned> read{0};
    std::atomic<unsigned> epoch{1};
    struct Bin {
        double aa=0,bb=0,ab=0,dd=0;
        float pl=0,pr=0,input=0,plate=0,fitting=0,contacts=0;
        unsigned count=0,cross=0;
        bool hit=false;
    } bin;
    // Sixteen complex filters, two cascaded poles per channel, centred on
    // the last struck note. The two channel powers are combined only after
    // filtering so a wide or opposite-polarity response is still measurable.
    struct Harmonics {
        struct Band {
            double x=0,y=0,gain=0;
            double a[4]{},b[4]{};
            void step(double left,double right) noexcept {
                for(int n=0;n<4;n+=2){
                    const double ar=a[n],ai=a[n+1],br=b[n],bi=b[n+1];
                    a[n]=x*ar-y*ai+gain*(n?right:left);
                    a[n+1]=y*ar+x*ai;
                    b[n]=x*br-y*bi+gain*a[n];
                    b[n+1]=y*br+x*bi+gain*a[n+1];
                }
            }
            float level() const noexcept {
                return float(std::sqrt(2.*(b[0]*b[0]+b[1]*b[1]+b[2]*b[2]+b[3]*b[3])));
            }
        } bank[16]{};
        float live[16]{},maximum[16]{},prior[16]{};
        int mode=-1,count=0;
        float tuned=-100;
        bool struck=false;
        void clear() noexcept { if(mode>=0)*this=Harmonics{}; }
        void tune(float note,double rate) noexcept {
            constexpr double turn=6.283185307179586;
            const double f=440.*std::exp2((note-69.)/12.);
            const double width=std::clamp(.15*f,2.,65.);
            const double normal=std::exp(-turn*width/rate);
            int n=0;
            while(n<16&&(n+1)*f<rate*.5){
                const auto angle=turn*(n+1)*f/rate;
                // Narrow near Nyquist to reject the reflected negative band.
                const double edge=.15*(rate*.5-(n+1)*f);
                const double pole=edge>=width?normal:std::exp(-turn*edge/rate);
                bank[n].gain=1.-pole;
                bank[n].x=pole*std::cos(angle);
                bank[n].y=pole*std::sin(angle);
                ++n;
            }
            for(int j=n;j<count;++j)bank[j]={};
            count=n;tuned=note;
        }
        void step(float l,float r,int program,float note,double rate,bool strike) noexcept {
            if(mode!=program){clear();mode=program;}
            if(strike){
                // Snapshot only a preceding, actually measured strike.
                // Auto-detected peaks in a tail never advance this memory.
                for(int i=0;i<16;++i){
                    prior[i]=struck?maximum[i]:0.f;
                    live[i]=maximum[i]=0;
                    bank[i]={};
                }
                tuned=-100;
                struck=true;
            }
            if(tuned!=note)tune(note,rate);
            for(int i=0;i<count;++i)bank[i].step(l,r);
        }
        void finish(float peak) noexcept {
            for(int i=0;i<16;++i){
                const auto a=i<count&&peak>1.e-9f?bank[i].level():0.f;
                live[i]=a>1.e-8f?a:0.f;
                if(struck)maximum[i]=std::max(maximum[i],live[i]);
            }
        }
    } harmonics;
    double rate=48000,clock=0;
    float last=0,follow=0;
    unsigned ms=0,hold=0;
    bool started=false;
    static float clean(float x) noexcept {return std::isfinite(x)?x:0.f;}
public:
    struct State {
        float note=52,mode=0,bpm=112,p[5]{},info[4]{},voltages[3]{},phase=0;
    };
    std::atomic<bool> active{false};
    // Call prepare, reset and beginBlock on the audio side only.
    void prepare(double sr) noexcept {
        rate=std::isfinite(sr)&&sr>0?std::clamp(sr,8000.,768000.):48000.;
        reset();
    }
    void reset() noexcept {
        started=false;clock=0;ms=hold=0;last=follow=0;bin={};harmonics.clear();
        epoch.fetch_add(1,std::memory_order_release);
    }
    bool beginBlock() noexcept {
        if(!active.load(std::memory_order_acquire)){
            if(started)reset();
            return false;
        }
        started=true;
        return true;
    }
    // Optional second destination receives 16 live amplitudes, then the
    // fixed per-band maxima of the preceding strike. Each buffer is 32 floats.
    bool pop(float* out,float* bands=nullptr) noexcept {
        auto at=read.load(std::memory_order_relaxed);
        const auto stop=write.load(std::memory_order_acquire);
        while(at!=stop){
            const Packet& p=packets[at];
            const bool valid=p.epoch==epoch.load(std::memory_order_acquire);
            if(valid){
                std::memcpy(out,p.q,sizeof(p.q));
                if(bands){
                    if(p.hasBands)std::memcpy(bands,p.bands,sizeof(p.bands));
                    else std::fill_n(bands,32,0.f);
                }
            }
            at=(at+1)&mask;
            read.store(at,std::memory_order_release);
            if(valid)return true;
        }
        return false;
    }
    // Feed after gain, bypass and mono folding. Input taps are compensated
    // for the same plug-in latency. Clock remainder carries over host blocks.
    void sample(float l,float r,float il,float ir,const State& state,bool hit,bool bypass,bool slack=false,bool resonance=false) noexcept {
        l=clean(l); r=clean(r); il=clean(il); ir=clean(ir);
        if(resonance){
            if(slack||bypass)harmonics.clear();
            else harmonics.step(l,r,int(state.mode),state.note,rate,hit);
        }
        auto& b=bin;
        b.aa+=double(l)*l; b.bb+=double(r)*r; b.ab+=double(l)*r;
        const double delta=double(l)-last;
        b.dd+=delta*delta;
        if(last<=0&&l>0)++b.cross;
        last=l;
        b.pl=std::max(b.pl,std::abs(l)); b.pr=std::max(b.pr,std::abs(r));
        b.input=std::max(b.input,std::max(std::abs(il),std::abs(ir)));
        b.hit|=hit;
        if(slack&&!bypass){
            b.plate=std::max(b.plate,state.info[0]);
            b.fitting=std::max(b.fitting,state.info[1]);
            b.contacts+=state.info[2];
        }
        ++b.count;
        clock+=1000.;
        if(clock<rate)return;
        clock-=rate;
        const float peak=std::max(b.pl,b.pr);
        const bool hasBands=resonance&&!slack&&!bypass;
        if(hasBands)harmonics.finish(peak);
        if(hold)--hold;
        const bool onset=!bypass&&(b.hit||(!hold&&peak>1e-5f&&peak>follow*1.85f));
        if(onset)hold=24;
        follow=std::max(peak,follow*.96f);
        if(++ms>16000000u)ms=1; // Keep each time step distinct in binary32.
        auto at=write.load(std::memory_order_relaxed);
        const auto next=(at+1)&mask;
        if(next!=read.load(std::memory_order_acquire)){
            Packet& packet=packets[at];
            packet.epoch=epoch.load(std::memory_order_relaxed);
            packet.hasBands=hasBands;
            if(hasBands){
                std::copy_n(harmonics.live,16,packet.bands);
                std::copy_n(harmonics.prior,16,packet.bands+16);
            }
            auto* q=packet.q;
            q[0]=float(ms);q[1]=l;q[2]=r;
            q[3]=float(std::sqrt(b.aa/b.count));q[4]=float(std::sqrt(b.bb/b.count));
            q[5]=peak;q[6]=b.pl;q[7]=b.pr;
            q[8]=il;q[9]=ir;q[10]=b.input;
            const double power=std::sqrt(b.aa*b.bb);
            q[11]=power>1e-22?float(std::clamp(b.ab/power,-1.,1.)):0.f;
            q[12]=float(b.cross);q[13]=float(std::sqrt(b.dd/b.count));
            q[14]=onset?1.f:0.f;q[15]=clean(state.note);q[16]=clean(state.mode);q[17]=clean(state.bpm);
            for(int j=0;j<5;++j)q[18+j]=clean(state.p[j]);
            for(int j=0;j<4;++j)q[23+j]=clean(state.info[j]);
            for(int j=0;j<3;++j)q[27+j]=clean(state.voltages[j]);
            if(resonance)q[26]=b.hit&&!bypass?1.f:0.f;
            if(slack){q[23]=b.plate;q[24]=b.fitting;q[25]=b.contacts;}
            q[30]=clean(state.phase);q[31]=bypass?1.f:0.f;
            write.store(next,std::memory_order_release);
        }
        bin={};
    }
};
}
