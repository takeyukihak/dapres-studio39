// SPDX-License-Identifier: GPL-3.0-or-later
// Independent 48 kHz test runner. This file is not part of the plug-in.
#include "Filters.h"
#include <array>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <limits>

using dapres::Filters;
namespace {
void require(bool test, const char* why) {
    if (!test) {
        std::fprintf(stderr, "FAIL %s\n", why);
        std::exit(1);
    }
}
int modes(int kind) { return kind == 19 ? 2 : kind == 20 ? 3 : 1; }
float randomValue(unsigned& state) {
    state = state * 1664525u + 1013904223u;
    return float(state >> 8) / 16777216.f;
}
void tests(int kind) {
    Filters p(kind), other(kind);
    unsigned state = 67;
    double highest = 0;
    for (int mode = 0; mode < modes(kind); ++mode) {
        // Test max resonance even before the first audio sample. The port
        // must not insert a hidden audition impulse or drive the other path.
        p.set(mode, .6f, 1, .4f, 1, .85f);
        p.reset();
        for (int i = 0; i < 48000; ++i) {
            float l = 0, r = 0;
            p.tick(l, r);
            require(l == 0 && r == 0, "max-resonance idle");
        }
        for (int i = 0; i < 4800; ++i) {
            float l = i == 0 ? .25f : 0.f, r = 0;
            p.tick(l, r);
            require(r == 0, "channel leakage");
        }
        // Dirty one instance, reset, and verify the entire output agrees
        // with a second instance interleaved in reverse channel order.
        p.set(mode, .54f, .4f, .37f, .56f, .23f);
        other.set(mode, .54f, .4f, .37f, .56f, .23f);
        p.reset(); other.reset();
        float peak = 0;
        for (int i = 0; i < 8192; ++i) {
            float l = randomValue(state) - .5f, r = randomValue(state) - .5f, x = r, y = l;
            p.tick(l, r); other.tick(x, y);
            require(l == y && r == x, "reset or stereo permutation");
            peak = std::max({peak, std::abs(l), std::abs(r)});
        }
        require(peak > .001f, "no signal through main output");
    }
    p.reset();
    for (int n = 0; n < 48000 * 4; ++n) {
        if (n % 47 == 0) {
            float v[5];
            for (float& knob : v) knob = randomValue(state);
            if (n % (47 * 8) == 0) for (float& knob : v) knob = (n / (47 * 8)) % 2 ? 0.f : 1.f;
            p.set((n / 47) % modes(kind), v[0], v[1], v[2], v[3], v[4]);
        }
        float l = randomValue(state) * 9 - 4.5f, r = randomValue(state) * 9 - 4.5f;
        if (n % 953 == 0) l = std::numeric_limits<float>::infinity();
        if (n % 821 == 0) r = std::numeric_limits<float>::quiet_NaN();
        p.tick(l, r);
        require(std::isfinite(l) && std::isfinite(r), "nonfinite output");
        highest = std::max({highest, double(std::abs(l)), double(std::abs(r))});
        require(highest <= 2.100001, "rail bound");
    }
    std::printf("PASS %d  modes=%d  idle, leakage, reset, stereo, 192000 stress frames  peak=%.7f\n",
                kind, modes(kind), highest);
}
void flatShelf() {
    Filters f(21);
    f.set(0,.5f,.5f,.5f,.5f,0);
    unsigned rng = 42;
    for (int i = 0; i < 48000; ++i) {
        float a = randomValue(rng), b = -randomValue(rng);
        float l = a, r = b;
        f.tick(l,r);
        require(a == l && b == r, "flat EQ");
    }
    std::puts("PASS Strata flat EQ  48000 stereo frames");
}
// compare.mjs provides binary Float32 records of mode, five controls and
// two input samples. Write interleaved Float32 audio only to its pipe.
int render(int kind) {
    Filters p(kind);
    float v[8];
    while (std::fread(v, sizeof(float), 8, stdin) == 8) {
        p.set(int(v[0]), v[1], v[2], v[3], v[4], v[5]);
        p.tick(v[6], v[7]);
        if (std::fwrite(v+6, sizeof(float), 2, stdout) != 2) return 1;
    }
    return std::ferror(stdin) || std::fflush(stdout) != 0;
}
} // namespace
int main(int argc, char** argv) {
    if (argc == 3 && std::strcmp(argv[1],"--render") == 0) return render(std::atoi(argv[2]));
    for (int kind = 19; kind <= 21; ++kind) tests(kind);
    flatShelf();
}
