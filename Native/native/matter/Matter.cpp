// D’APRÈS Matter / 03. Studio 30 adaptation, 2026-12-29.
// Parameter order, excitation levels, alternating geometry and monitor after
// Takeyuki Hakozaki. Elements DSP by Émilie Gillet. See notices in mi/.
#include "Matter.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <new>
#include "elements/dsp/part.h"
#include "stmlib/utils/random.h"

namespace dapres {
namespace matter_detail {
constexpr int block=16, rate=32000;
static_assert(elements::kMaxBlockSize==block,"Elements clock");
float safe(float v,float minVal=0.f,float maxVal=1.f) noexcept {
    return std::isfinite(v)?std::clamp(v,minVal,maxVal):0.f;
}
struct Body {
    elements::Part part;
    alignas(16) std::uint16_t reverb[65536];
    float left[block],right[block];
};
struct ScopedSeed {
    std::uint32_t& local;
    std::uint32_t saved;
    explicit ScopedSeed(std::uint32_t& seed) noexcept:local(seed),saved(stmlib::Random::state()) {
        stmlib::Random::Seed(seed);
    }
    ~ScopedSeed(){local=stmlib::Random::state();stmlib::Random::Seed(saved);}
};
float monitor(float value,double& dc) noexcept {
    dc+=.0013*(value-dc);
    if(std::abs(dc)<1.e-45)dc=0;
    return static_cast<float>(.58*std::tanh(.66*(value-dc)));
}
}
struct Matter::Impl {
    matter_detail::Body body{};
    int mode=0;
    float geometry=.33f,exciter=.48f,brightness=.71f,damping=.55f,alternation=.27f;
    int key=-1,index=0,release=0;
    float transpose=0,strength=.86f;
    bool held=false,pending=false,alternate=false;
    std::uint32_t seed=21;
    double dcL=0,dcR=0;
    void clear() noexcept {
        seed=21;
        matter_detail::ScopedSeed rng(seed);
        body.~Body();
        new(&body) matter_detail::Body();
        body.part.Init(body.reverb);
        body.part.set_easter_egg(false);
        body.part.set_bypass(false);
        body.part.set_resonator_model(elements::RESONATOR_MODEL_MODAL);
        key=-1;index=release=0;
        transpose=0;strength=.86f;
        held=pending=false;alternate=true;
        dcL=dcR=0;
    }
    bool render() noexcept {
        using namespace matter_detail;
        ScopedSeed rng(seed);
        auto& p=*body.part.mutable_patch();
        // Studio 30's direct Studio 13 path. 4 excitations on one resonator.
        p.exciter_envelope_shape=1.f;
        p.exciter_signature=0.f;
        p.exciter_bow_level=(mode==1||mode==3)?.7f:0.f;
        p.exciter_blow_level=(mode==2||mode==3)?.75f:0.f;
        p.exciter_strike_level=(mode==0||mode==3)?.9f:0.f;
        p.exciter_bow_timbre=p.exciter_blow_timbre=p.exciter_strike_timbre=exciter;
        p.exciter_blow_meta=.4f;p.exciter_strike_meta=.45f;
        p.resonator_position=.37f;
        // The stiffness lookup interpolates entry k and k+1 in a 257-entry table.
        p.resonator_geometry=safe(geometry+(alternate?.4f:-.4f)*alternation,0.f,.9995f);
        p.resonator_brightness=brightness;
        p.resonator_damping=damping;
        p.space=.28f;
        elements::PerformanceState perf{};
        perf.note=safe(float(key)+transpose,0.f,127.f);
        perf.strength=strength;
        // Re-articulation while a note is held needs a falling edge for one
        // native block. Leave all resonator and diffuser memory untouched.
        perf.gate=(held||pending) && !(pending&&body.part.gate());
        if(perf.gate)pending=false;
        const float silence[block]{};
        body.part.Process(perf,silence,silence,body.left,body.right,block);
        for(int i=0;i<block;++i)if(!std::isfinite(body.left[i])||!std::isfinite(body.right[i]))return false;
        return true;
    }
};
Matter::Matter():impl(std::make_unique<Impl>()){reset();}
Matter::~Matter()=default;
void Matter::reset() noexcept {impl->clear();}
void Matter::set(int m,float a,float b,float c,float d,float x) noexcept {
    using matter_detail::safe;
    auto& s=*impl;
    s.mode=std::clamp(m,0,3);
    s.geometry=safe(a);s.exciter=safe(b,0,.9995f);s.brightness=safe(c);
    s.damping=safe(d);s.alternation=safe(x);
}
void Matter::bend(float semitones) noexcept {impl->transpose=matter_detail::safe(semitones,-96.f,96.f);}
void Matter::noteOn(int note,float velocity) noexcept {
    if(note<0||note>127)return;
    velocity=matter_detail::safe(velocity);
    if(velocity<=0){noteOff(note);return;}
    auto& s=*impl;
    s.strength=.86f*std::sqrt(velocity);
    s.key=note;s.held=s.pending=true;
    s.alternate=!s.alternate;s.release=0;
}
void Matter::noteOff(int note) noexcept {if(impl->key==note)impl->held=false;}
void Matter::tick(float& left,float& right) noexcept {
    using namespace matter_detail;
    auto& s=*impl;
    if(s.key<0){left=right=0;return;}
    if(!s.index&&!s.render()){s.clear();left=right=0;return;}
    const int i=s.index;
    s.index=(s.index+1)%block;
    float gain=1.f;
    if(!s.held){
        // Preserve the physical decay, then fade the final 16 ms of the tail.
        constexpr int last=8*rate;
        ++s.release;
        if(s.release>last-512)gain=(last-s.release)/512.f;
        if(s.release>=last){
            const bool side=s.alternate;
            const float pitch=s.transpose;
            s.clear();s.alternate=side;s.transpose=pitch;
            left=right=0;return;
        }
    }
    left=monitor(s.body.left[i],s.dcL)*gain;
    right=monitor(s.body.right[i],s.dcR)*gain;
}
} // namespace dapres
