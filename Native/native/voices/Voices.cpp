// D’APRÈS • Facet / Alloy. MIT, 2026-12-29.
// Adapted from Takeyuki Hakozaki's Studio 30 control and stereo equations.
// Synthesis by Émilie Gillet, Mutable Instruments. Source notices in mi/.
#include "Voices.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <new>
#include "plaits/dsp/voice.h"
// These generated table IDs are only meaningful within their respective module.
#undef LUT_FM_FREQUENCY_QUANTIZER
#undef LUT_FM_FREQUENCY_QUANTIZER_SIZE
#include "braids/macro_oscillator.h"
#include "stmlib/utils/random.h"

namespace dapres {
namespace voice_detail {
constexpr int block=12;
constexpr double tau=6.28318530717958647692;
static_assert(plaits::kBlockSize==block && plaits::kMaxEngines==24,"Plaits firmware version");
static_assert(braids::MACRO_OSC_SHAPE_LAST==48,"Braids firmware version");
inline float finiteClip(float v,float lo=0.f,float hi=1.f) noexcept {
    return std::isfinite(v)?std::clamp(v,lo,hi):0.f;
}
struct Controls { int model; float a,b,c,d,x; };
struct Sample { float l,r; };
// Unlike the STM32, each plug-in owns its own RAM. Reinitialise in place,
// including fields that upstream relies on static zero-initialisation for.
template<typename T> struct Slot {
    alignas(T) unsigned char bytes[sizeof(T)]{};
    T* value;
    Slot() noexcept:value(new(bytes) T()){}
    ~Slot(){value->~T();}
    Slot(const Slot&)=delete;
    void clear() noexcept {
        value->~T();
        std::memset(bytes,0,sizeof bytes);
        value=new(bytes) T();
    }
};
struct Facet {
    alignas(16) std::uint8_t pool[65536]{};
    plaits::Voice voice;
    void init() noexcept {
        stmlib::BufferAllocator alloc(pool,sizeof pool);
        voice.Init(&alloc);
    }
    void generate(const Controls& p,float note,bool gate,Sample* dst) noexcept {
        plaits::Patch patch{};
        patch.note=note; patch.engine=p.model; patch.harmonics=p.a;
        patch.timbre=p.b; patch.morph=p.c; patch.decay=p.d;
        patch.lpg_colour=.6f;
        plaits::Modulations mod{};
        mod.trigger_patched=true; mod.trigger=gate?1.f:0.f;
        plaits::Voice::Frame f[block]{};
        voice.Render(patch,mod,f,block);
        for(int k=0;k<block;++k) {
            const float mid=(int(f[k].out)+int(f[k].aux))/65536.f;
            const float side=(int(f[k].out)-int(f[k].aux))*p.x/32768.f;
            dst[k]={mid+side,mid-side};
        }
    }
};
struct Alloy {
    braids::MacroOscillator osc;
    int gain=0;
    void init() noexcept {osc.Init();}
    static int adc(float v) noexcept {return std::clamp(int(v+.5f),0,4095);}
    void generate(const Controls& p,float note,bool hit,bool mirror,float lfo,Sample* dst) noexcept {
        // Studio 30's nominal 12-bit conversions and factory pitch calibration.
        const float timbre=p.a+(mirror?p.x*(1.f-2.f*p.a):0.f);
        const int cv=adc((128.f*note-50.f)*4096.f/15401.f);
        const int fm=adc(2048.f+(2.f*p.c-1.f)*lfo*.0996f*4096.f);
        const int pitch=((cv*15401)>>12)+50+(((fm-2048)*7680)>>12);
        osc.set_shape(static_cast<braids::MacroOscillatorShape>(p.model));
        osc.set_pitch(int16_t(std::clamp(pitch,0,16383)));
        osc.set_parameters(int16_t(adc(timbre*4095.f)*8),int16_t(adc(p.b*4095.f)*8));
        std::uint8_t sync[2*block]{};
        if(hit){osc.Strike();sync[0]=1;}
        std::int16_t f[2*block]{};
        osc.Render(sync,f,2*block);
        for(auto& v:f) {
            v=int16_t(int(v)*gain>>16);
            gain+=(65535-gain)>>4;
        }
        // Braids produces 96 kHz. The Studio monitor averages adjacent samples.
        for(int k=0;k<block;++k) {
            const float mono=(int(f[k*2])+int(f[k*2+1]))/65536.f;
            dst[k]={mono,mono};
        }
    }
};
// stmlib's pinned Random is thread-local. Scope each use to one voice, then
// restore the caller's state, including on reset or nested rendering.
struct RandomScope {
    uint32_t& seed;
    uint32_t saved;
    explicit RandomScope(uint32_t& s) noexcept:seed(s),saved(stmlib::Random::state()) {
        stmlib::Random::Seed(s);
    }
    ~RandomScope(){seed=stmlib::Random::state();stmlib::Random::Seed(saved);}
};
struct Lane {
    std::unique_ptr<Slot<Facet>> facet;
    std::unique_ptr<Slot<Alloy>> alloy;
    int key=-1, index=0;
    std::uint64_t order=0;
    uint32_t seed=21;
    float gain=0, velocity=0;
    bool held=false, hit=false, mirror=false;
    Sample buffer[block]{};
    void initialise() noexcept {
        RandomScope scope(seed);
        if(facet){facet->clear();facet->value->init();}
        else {alloy->clear();alloy->value->init();}
        index=0;
        hit=true;
    }
    void render(const Controls& p,float bend,float lfo,Sample& mix) noexcept {
        if(key<0)return;
        if(index==0){
            RandomScope scope(seed);
            const float pitch=std::clamp(key+bend,0.f,127.f);
            if(facet)facet->value->generate(p,pitch,held||hit,buffer);
            else alloy->value->generate(p,pitch,hit,mirror,lfo,buffer);
            hit=false;
        }
        const auto s=buffer[index];
        if(++index==block)index=0;
        if(held) gain=std::min(1.f,gain+1.f/48.f);
        else gain*=.9989f;
        if(!held && gain<.00001f){key=-1;return;}
        mix.l+=s.l*gain*velocity;
        mix.r+=s.r*gain*velocity;
    }
};
inline float monitor(float v,double& dc) noexcept {
    dc+=.0013*(v-dc);
    if(std::abs(dc)<1.e-45)dc=0;
    return float(.58*std::tanh(.66*(v-dc)));
}
}
using namespace voice_detail;
struct Voices::Impl {
    explicit Impl(int kind):facet(kind==1) {
        p=facet?Controls{12,.34f,.46f,.38f,.65f,.45f}:Controls{14,.43f,.51f,.55f,.24f,.25f};
        for(auto& lane:lanes){
            if(facet)lane.facet=std::make_unique<Slot<Facet>>();
            else lane.alloy=std::make_unique<Slot<Alloy>>();
        }
    }
    const bool facet;
    Controls p{};
    std::array<Lane,4> lanes{};
    std::uint64_t order=0;
    float bend=0;
    double phase=0,dcL=0,dcR=0;
    void clear() noexcept {
        for(auto& l:lanes){l.key=-1;l.held=false;l.gain=0;l.index=0;}
        order=0;phase=dcL=dcR=0;bend=0;
    }
};
Voices::Voices(int kind):impl(std::make_unique<Impl>(kind)){}
Voices::~Voices()=default;
void Voices::reset() noexcept {impl->clear();}
void Voices::set(int model,float a,float b,float c,float d,float x) noexcept {
    auto& s=*impl;
    const auto previous=s.p.model;
    s.p={std::clamp(model,0,s.facet?23:47),finiteClip(a),finiteClip(b),finiteClip(c),finiteClip(d),finiteClip(x)};
    if(s.p.model!=previous)for(auto& lane:s.lanes)if(lane.key>=0)lane.initialise();
}
void Voices::noteOn(int note,float vel) noexcept {
    if(note<0||note>127)return;
    vel=finiteClip(vel);
    if(!vel){noteOff(note);return;}
    auto& s=*impl;
    auto& lanes=s.lanes;
    Lane* l=&lanes.front();
    for(auto& i:lanes){
        if(i.key<0){l=&i;break;}
        if(i.held!=l->held ? !i.held : i.order<l->order) l=&i;
    }
    l->key=note;l->velocity=vel;l->gain=0;l->held=true;
    l->order=++s.order;l->mirror=!(s.order&1);
    l->seed=21u+uint32_t(s.order-1)*1664525u;
    l->initialise();
}
void Voices::noteOff(int key) noexcept {
    for(auto& l:impl->lanes)if(l.key==key)l.held=false;
}
void Voices::bend(float semitones) noexcept {impl->bend=finiteClip(semitones,-96,96);}
void Voices::tick(float& left,float& right) noexcept {
    auto& s=*impl;
    Sample mix{};
    float lfo=0;
    if(!s.facet){
        lfo=float(5*std::sin(s.phase*tau));
        s.phase+=(.1+7*s.p.d)/48000.;
        if(s.phase>=1)s.phase-=1;
    }
    bool active=false;
    for(auto& lane:s.lanes)if(lane.key>=0){active=true;lane.render(s.p,s.bend,lfo,mix);}
    if(!active){s.dcL=s.dcR=0;left=right=0;return;}
    left=monitor(mix.l,s.dcL);right=monitor(mix.r,s.dcR);
}
}
