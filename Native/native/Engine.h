#pragma once
#include <array>
#include <cstddef>
#include <memory>
#include "Modules.h"
namespace dapres {
struct Stereo {float l=0,r=0;};
struct Parameters {
    int mode=0,study=0;
    std::array<float,5> control{};
    float level=.8f, position=.3f, structure=.31f, brightness=.66f, damping=.62f, repeat=0;
    float size=.45f, density=.74f, texture=.68f, pitch=0, spread=.75f, feedback=.16f, reverb=.15f, scan=.18f, mix=.5f;
    bool freeze=false, sync=true;
    // Only the legacy Oliverb pre-delay uses this per-instance choice.
    bool legacyOliverb=true, legacyStretch=true;
    int root=43, span=12;
    float art=.5f, tempo=104;
    std::array<double,8> h{1,.76,.41,.89,.71,.2,.82,.53},t{.0625,.1875,.3125,.4375,.5625,.6875,.8125,.9375};
};
struct Transport { bool playing=false, hasPpq=false; double ppq=0,bpm=0; };
class Engine {
    struct Impl;
    std::unique_ptr<Impl> p;
public:
    explicit Engine(int product);
    ~Engine();
    int prepare(double sampleRate);
    void reset() noexcept;
    static std::size_t frostBytes() noexcept;
    bool saveFrost(void* dst) const noexcept;
    bool restoreFrost(const void* src, std::size_t size) noexcept;
    void setDX(const unsigned char*) noexcept;
    void clearFrost() noexcept;
    void block(const Parameters&,const Transport&) noexcept;
    void midi(unsigned char status, unsigned char d1, unsigned char d2) noexcept;
    Stereo tick(Stereo in, bool bypass=false) noexcept;
    struct Motion {
        float note=52,plate=0,fitting=0;
        unsigned strikes=0,contacts=0;
    };
    Motion motion() const noexcept;
    float phase() const noexcept;
    float activity() const noexcept;
};
}
