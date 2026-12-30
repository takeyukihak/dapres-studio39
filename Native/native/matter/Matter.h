// D’APRÈS Matter / 03. 32 kHz stereo, one physical body per instance.
#pragma once
#include <memory>
namespace dapres {
class Matter final {
public:
    Matter();
    ~Matter();
    Matter(const Matter&)=delete;
    Matter& operator=(const Matter&)=delete;
    void reset() noexcept;
    void noteOn(int note,float velocity) noexcept;
    void noteOff(int note) noexcept;
    void bend(float semitones) noexcept;
    void set(int model,float geometry,float exciter,float brightness,float damping,float alternation) noexcept;
    void tick(float& left,float& right) noexcept;
private:
    struct Impl;
    std::unique_ptr<Impl> impl;
};
}
