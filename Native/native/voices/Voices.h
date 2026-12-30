// D’APRÈS • Facet / Alloy. Real-time host for Mutable Instruments engines.
// MIT, 2026-12-29. See README.md and upstream notices under mi/.
#pragma once
#include <memory>

namespace dapres {
class Voices final {
public:
    explicit Voices(int kind); // 1 Facet or 2 Alloy
    ~Voices();
    Voices(const Voices&) = delete;
    Voices& operator=(const Voices&) = delete;
    void reset() noexcept;
    void set(int model,float a,float b,float c,float d,float x) noexcept;
    void noteOn(int note,float vel) noexcept;
    void noteOff(int key) noexcept;
    void bend(float semitones) noexcept;
    void tick(float& left,float& right) noexcept;
private:
    struct Impl;
    std::unique_ptr<Impl> impl;
};
}
