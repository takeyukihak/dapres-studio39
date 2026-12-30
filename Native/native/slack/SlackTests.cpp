// SPDX-License-Identifier: GPL-3.0-or-later
// Local unit tests and the 24-frame transport used by compare.mjs.
#include "Slack.h"
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <iostream>
#include <limits>
#include <new>
#include <string>
#ifdef _WIN32
#include <fcntl.h>
#include <io.h>
#endif

namespace {
bool measure = false;
unsigned allocations = 0;
using dapres::Slack;
static_assert(sizeof(float) == 4 && std::numeric_limits<float>::is_iec559, "Float32 required");

void check(bool success, const char* label) {
    if (!success) { std::cerr << "FAIL " << label << '\n'; std::exit(1); }
}

struct Frame { float l = 0, r = 0; };
Frame render(Slack& s) {
    Frame frame;
    s.render(frame.l, frame.r);
    check(std::isfinite(frame.l) && std::isfinite(frame.r) &&
          std::abs(frame.l) <= .58f && std::abs(frame.r) <= .58f, "monitor bounds");
    return frame;
}

bool equal(Frame a, Frame b) { return a.l == b.l && a.r == b.r; }

void tests() {
    Slack untouched, test, reference, neighbour;
    check(untouched.contacts() == 0, "initial state");
    const float nan = std::numeric_limits<float>::quiet_NaN();
    const float inf = std::numeric_limits<float>::infinity();
    untouched.noteOn(52, 0);
    untouched.noteOn(52, nan);
    untouched.noteOn(52, inf);
    untouched.noteOn(-1, 1);
    untouched.noteOn(128, 1);
    for (int i = 0; i < 48000; ++i)
        check(equal(render(untouched), {}), "silence until valid note");
    measure = true;
    test.noteOn(52, .98f);
    reference.noteOn(52, .98f);
    test.noteOff(52);
    double energy = 0;
    for (int i = 0; i < 48000; ++i) {
        if (i % 509 == 0) neighbour.reset();
        if (i % 57 == 0) neighbour.noteOn((i / 57) % 128, .9f);
        render(neighbour);
        const auto a = render(test), b = render(reference);
        check(equal(a,b), "note off natural decay, track independence");
        energy += a.l*a.l + a.r*a.r;
    }
    check(energy > 1 && test.contacts() > 0, "normal excitation");
    test.reset();
    check(test.contacts() == 0 && equal(render(test), {}), "reset to silence");
    const auto standard = reference.contacts();
    test.set(1.f,.66f,.62f,.3f); test.reset(); test.noteOn(52, .98f);
    for (int i=0; i<48000; ++i) render(test);
    check(test.contacts()==0, "wide gap has no contact");
    test.set(.31f,.66f,.62f,.3f); test.reset(); test.noteOn(52,.02f);
    for (int i=0; i<48000; ++i) render(test);
    check(test.contacts()==0, "soft hit has no contact");
    test.reset(); reference.reset();
    for (int i=0; i<4; ++i) test.noteOn(52, .15f);
    reference.noteOn(52, .15f);
    check(render(test).l > 3*render(reference).l, "simultaneous strikes");
    test.reset(); reference.reset();
    test.setPitchBend(12); test.noteOn(57, 1); reference.noteOn(69, 1);
    for (int i=0; i<48000; ++i) check(equal(render(test),render(reference)), "pitch bend");
    test.reset(); test.set(-4,nan,inf,4);
    test.setPitchBend(nan); test.noteOn(127,100);
    render(test); test.reset();
    float peak = 0;
    constexpr int stressFrames = 48000 * 30;
    for (int i = 0; i < stressFrames; ++i) {
        if (i%383 == 0) {
            const int k = i / 383;
            test.set(float(k&1),float((k>>1)&1),float((k>>2)&1),float((k>>3)&1));
            test.setPitchBend(float(k%49-24));
        }
        if (i%149 == 0) test.noteOn((i/149)%128, .1f+.9f*(i%37)/36.f);
        const Frame frame = render(test);
        peak = std::max(peak,std::max(std::abs(frame.l),std::abs(frame.r)));
    }
    measure = false;
    check(allocations == 0, "operator new in audio path");
    std::cout << "PASS native: silence, note off, isolation, reset, 4 simultaneous notes, pitch bend, parameter bounds\n"
                 "PASS native: 48 kHz, MIDI 52, velocity 0.98, 1 s: " << standard <<
                 " contacts (wide gap 0, soft 0)\n"
                 "PASS stress: " << stressFrames << " frames, peak " << peak
              << ", C++ new calls " << allocations << '\n';
}

void stream() {
#ifdef _WIN32
    _setmode(_fileno(stdout), _O_BINARY);
#endif
    Slack dsp;
    int restart, note, offset;
    float vel, bend, s, b, d, p;
    while (std::cin >> restart >> note >> offset >> vel >> bend >> s >> b >> d >> p) {
        if (restart != 0) dsp.reset();
        dsp.set(s,b,d,p);
        dsp.setPitchBend(bend);
        float samples[48]{};
        for (int i = 0; i < 24; ++i) {
            if (i == offset) dsp.noteOn(note,vel);
            dsp.render(samples[i*2],samples[i*2+1]);
        }
        const std::uint32_t events=dsp.contacts();
        std::cout.write(reinterpret_cast<const char*>(samples),sizeof(samples));
        std::cout.write(reinterpret_cast<const char*>(&events),sizeof(events));
    }
    check(std::cin.eof(), "unexpected test input");
}
}

// Count allocations during the native exercises, including the first attack.
void* operator new(std::size_t n) {
    if (measure) ++allocations;
    if (void* p=std::malloc(n ? n : 1)) return p;
    throw std::bad_alloc();
}
void* operator new[](std::size_t n) { return ::operator new(n); }
void operator delete(void* p) noexcept { std::free(p); }
void operator delete[](void* p) noexcept { std::free(p); }
void operator delete(void* p, std::size_t) noexcept { std::free(p); }
void operator delete[](void* p, std::size_t) noexcept { std::free(p); }

int main(int argc,char** argv) {
    if (argc == 2 && std::strcmp(argv[1],"--compare")==0) stream();
    else tests();
}
