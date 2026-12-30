// SPDX-License-Identifier: GPL-3.0-or-later
// D’APRÈS / Studio 30 by Takeyuki Hakozaki. C++17 stereo port, 2026-12-29.
// See reference/filter-models.js, blades-curves.js and shelves-model.js.
// Nominal board references by Émilie Gillet, CC BY-SA 3.0. See README.md.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>

namespace dapres {
namespace filter_detail {
constexpr double pi = 3.14159265358979323846;
constexpr double fs = 48000.;
constexpr double mix(double a, double b, double t) { return a + t * (b - a); }
constexpr double parallel(double a, double b) { return a * b / (a + b); }
inline double unit(double x) { return std::isfinite(x) ? std::clamp(x, 0., 1.) : 0.; }
inline double toVolts(float x) { return std::isfinite(x) ? std::clamp(5. * x, -12., 12.) : 0.; }
inline double rail(double v) { return std::clamp(v, -10.5, 10.5); }
inline double limit(double x, double start=8., double span=2.5) {
    if (x > start) return start + span * std::tanh((x - start) / span);
    if (x < -start) return -start + span * std::tanh((x + start) / span);
    return x;
}
inline double pole(double r, double c) { return 1. - std::exp(-1. / (fs * r * c)); }
inline double hz(double lo, double hi, double knob, double cv) {
    return std::clamp(lo * std::exp2(knob * std::log2(hi / lo) + cv), 2., 21000.);
}
struct Controls {
    int mode = 0;
    double a = 0., b = 0., c = 0., d = 0., x = 0.;
};

// Divide. Build a shared immutable table at load time. Table indices, number
// of bisections, voltage units and nonlinear knees follow Studio's model.
inline const std::array<double, 4097> diode = [] {
    std::array<double, 4097> table{};
    for (unsigned i = 1; i < table.size(); ++i) {
        const double u = i / 512.;
        double a = 0., b = std::min(.8, u);
        for (int n = 0; n < 30; ++n) {
            const double v = (a + b) * .5;
            if (v + .000504 * std::sinh(v / .0453) > u) b = v;
            else a = v;
        }
        table[i] = (a + b) * .5;
    }
    return table;
}();
inline double pairVoltage(double x) {
    const double u = std::min(std::abs(x) * 512., 4095.99999);
    const auto i = static_cast<unsigned>(u);
    return std::copysign(mix(diode[i], diode[i+1], u - i), x);
}
inline double fold(double x) {
    const double y = 1.3 * pairVoltage(x) - .3 * x;
    return 2. * pairVoltage(y) - y;
}
inline const double freqSmooth = pole(31000, 220e-12);
inline const double resSmooth = pole(20000, 220e-12);
constexpr double v2164 = 2.302585092994045684 / (20. * .033);
constexpr double drive = .4 * 100 / 62 + .4 - .01;
constexpr double driveScale = 1. / (drive * (120. / 62) * (200. / 62) *
                                  (parallel(10,62) / (30 + parallel(10,62))));
struct Blade {
    double bp = 0., lo = 0., logHz = 0., resonance = 0.;
    double g = 0., k = 0., denominator = 1.;
    bool primed = false;

    void track(double frequency, double r) {
        const double pitch = std::log2(frequency);
        if (!primed) {
            logHz = pitch;
            resonance = r;
            primed = true;
        } else {
            const double prev = logHz, priorR = resonance;
            logHz += freqSmooth * (pitch - prev);
            resonance += resSmooth * (r - priorR);
            if (logHz == prev && resonance == priorR) return;
        }
        g = std::tan(pi * std::exp2(logHz) / (fs * 2));
        k = 2 * std::exp(-v2164 * resonance) - .1;
        denominator = 1 + g * (g + k);
    }

    // Per-core pot positions are fixed at the unpatched Studio defaults.
    template<int index> double sample(double u) {
        constexpr double shape = index == 0 ? 0. : .16;
        constexpr double taper = shape * (.18 + .82 * shape);
        constexpr double s = parallel(10 * (1 - taper), 62);
        constexpr double f = parallel(10 * taper, 5.1);
        constexpr double dry = (200. / 62) * s / (30 + s);
        constexpr double wet = (200. / 5.1) * f / (5.1 + f);
        constexpr double m = 2 * (index == 0 ? .08 : .43);
        const double v = limit(drive * driveScale * u, 4.5, 1.2);
        const double x = limit(dry * v + (wet ? wet * fold(v) : 0.));
        double b = (bp + g * (x - lo)) / denominator;
        if (std::abs(b) > 5.5)
            b = std::copysign(5.5 + (std::abs(b) - 5.5) * denominator /
                             (denominator + g * 28), b);
        const double l = lo + g * b;
        bp = std::clamp(2 * b - bp, -32., 32.);
        lo = std::clamp(2 * l - lo, -32., 32.);
        return limit((120. / 62) * mix(l, b, m));
    }
};
struct Divide {
    Blade first{}, second{};
    double lastA = 0., lastB = 0., previous = 0.;
    double run(const Controls& p, double in) {
        const double cvA = p.x * lastB * .32, cvB = -p.x * lastA * .32;
        first.track(hz(8.,18000.,p.a,cvA), p.b);
        second.track(p.mode == 1 ? hz(8.,18000.,p.a+p.c-.5,cvA+cvB)
                                : hz(8.,18000.,p.c,cvB), p.d);
        // Routing at 0.5, input II normalled to I. Each channel owns both
        // filter cores. Unlike the audition patch no excitation is injected.
        const double half = (previous + in) * .5;
        const double midA = first.sample<0>(half), midB = second.sample<1>(half);
        const double endA = first.sample<0>(in), endB = second.sample<1>(in);
        const double outA = (lastA + 2 * midA + endA) * .25;
        const double outB = (lastB + 2 * midB + endB) * .25;
        lastA = endA;
        lastB = endB;
        previous = in;
        return mix(outA, outB, .5);
    }
};

// Liquid. The main LP VCA is the only output exposed to the host. The other
// jacks in Studio are read-only taps and do not change the state equations.
inline const double poleSmooth = pole(18000, 560e-12);
inline const double oldSense = pole(301000, 220e-9), newSense = pole(34700, 4.7e-6);
inline const double oldAC = pole(101000, 4.7e-6), newAC = pole(101500, 4.7e-6);
inline const double oldGain = 1 + .4 * std::tanh((12. * 27 / 42 - 5) * .5);
inline const double newGain = 1 + .4 * std::tanh(1.);
struct Liquid {
    double a = 0., b = 0., c = 0., d = 0.;
    double previous = 0., previousSense = 0., previousLP = 0.;
    double dcSense = 0., dcAmp = 0., logHz = 0., q = 0., gain = 0.;
    double G = 0., G2 = 0., G3 = 0., G4 = 0., knee = 0., qk = 0., qt = 0., kt = 0.;
    bool primed = false, wasLegacy = false;

    void track(const Controls& p, bool legacy, double cv) {
        const double pitch = std::log2(legacy ? hz(18.,18000.,p.a,cv) : hz(20.,20000.,p.a,cv));
        const double r = p.b * (legacy ? 5. : 4. / .75);
        const double targetQ = r <= 5 ? r : 5 + .75 * std::tanh((r - 5) / .75);
        const double targetGain = legacy ? oldGain : newGain;
        if (!primed) {
            logHz = pitch;
            q = targetQ;
            gain = targetGain;
            primed = true;
        } else {
            const double prev = logHz, priorQ = q;
            logHz += poleSmooth * (pitch - logHz);
            q += (legacy ? .547 : .518) * (targetQ - q);
            gain += (legacy ? .55 : .615) * (targetGain - gain);
            if (legacy == wasLegacy && logHz == prev && q == priorQ) return;
        }
        wasLegacy = legacy;
        const double g = std::tan(pi * std::exp2(logHz) / (fs * 2));
        G = g / (1 + g); G2 = G * G; G3 = G2 * G; G4 = G3 * G;
        knee = legacy ? .0517 * 23 / .33 : .0517 * 34.7 / 1.5;
        qk = q * knee;
        qt = q * G4;
        kt = knee * (1 + qt);
    }
    double substep(double x, double ac, bool legacy, double poles) {
        const double P = 1 - G;
        const double A = P * a, B = P * b + G * A, C = P * c + G * B, D = P * d + G * C;
        const double delta = (legacy ? 23. / (301 * .33) : 1.) * ac - D - G4 * x;
        double feedback = 0.;
        if (q > 0) {
            double lo = -qk, hi = qk;
            feedback = qk * std::tanh(delta / kt);
            for (int n = 0; n < 6; ++n) {
                const double y = std::tanh((delta - G4 * feedback) / knee);
                const double err = feedback - qk * y;
                if (std::abs(err) < 1e-11) break;
                if (err > 0) hi = feedback;
                else lo = feedback;
                const double next = feedback - err / (1 + qt * (1 - y * y));
                feedback = next > lo && next < hi ? next : .5 * (lo + hi);
            }
        }
        const double first = A + G * (x + feedback), second = B + G2 * (x + feedback);
        const double third = C + G3 * (x + feedback), fourth = D + G4 * (x + feedback);
        a = 2 * first - a; b = 2 * second - b;
        c = 2 * third - c; d = 2 * fourth - d;
        return mix(legacy ? -33. / 39 * second : second,
                   legacy ? -fourth : fourth, poles);
    }
    double run(const Controls& p, double in) {
        const bool legacy = p.mode == 2;
        // Normalize a copy of this channel to the FM jack. A centred depth
        // nulls the modulation and reproduces Studio's unpatched input.
        track(p, legacy, (2 * p.d - 1) * in);
        const double x = legacy ? in : limit(limit(5 * p.c * in, 2.9, 1.05));
        dcSense += (legacy ? oldSense : newSense) * (x - dcSense);
        const double sense = x - dcSense;
        const double poles = p.mode == 1 ? p.x : 1 - p.x;
        const double mid = substep((previous + x) * .5, (previousSense + sense) * .5, legacy, poles);
        const double lp = substep(x, sense, legacy, poles);
        previous = x; previousSense = sense;
        const double l = (previousLP + 2 * mid + lp) * .25;
        previousLP = lp;
        dcAmp += (legacy ? oldAC : newAC) * (l - dcAmp);
        const double scale = legacy ? .0517 * 101 / .33 : .0517 * 101.5 / 1.5;
        return limit(gain * scale * std::tanh((l - dcAmp) / scale));
    }
};

// Strata. Studio's factory frequencies, manual Q range and direct CV path.
struct ShelfPanel {
    double g[4]{}, damp[2]{}, gain[4]{};
    ShelfPanel() {
        constexpr double frequencies[] = {90., 420., 2260., 8800.};
        for (int i = 0; i < 4; ++i) g[i] = std::tan((pi / fs) * frequencies[i]);
        damp[0] = 1 / std::pow(10., .42);
        damp[1] = 1 / std::pow(10., .62);
    }
    void set(const Controls& p) {
        const double positions[] = {p.a,p.b,p.c,p.d};
        for (int i = 0; i < 4; ++i) {
            const double tilt = (i == 0 ? -1 : i == 3 ? 1 : 0) * p.x * 9;
            const double db = std::clamp((positions[i] - .5) * 30 + tilt, -40., 15.);
            gain[i] = std::pow(10., db / 20) - 1;
        }
    }
};
struct Pole {
    double z = 0.;
    double step(double x, double g) {
        const double v = (x - z) * g / (1 + g), y = z + v;
        z = rail(y + v);
        return rail(y);
    }
};
struct Variable {
    double z1 = 0., z2 = 0.;
    double step(double x, double g, double d) {
        const double b = (z1 + g * (x - z2)) / (1 + g * (g + d)), l = z2 + g * b;
        z1 = rail(2 * b - z1); z2 = rail(2 * l - z2);
        return rail(b) * d;
    }
};
struct Strata {
    Pole lo{}, hi{};
    Variable first{}, second{};
    double run(const ShelfPanel& p, double in) {
        const double u = rail(in * .5);
        const double l = lo.step(u, p.g[0]), h = u - hi.step(u, p.g[3]);
        const double b1 = first.step(u, p.g[1], p.damp[0]);
        const double b2 = second.step(u, p.g[2], p.damp[1]);
        return rail(2 * (u + p.gain[0] * l + p.gain[1] * b1 + p.gain[2] * b2 + p.gain[3] * h));
    }
};
struct Channel {
    Divide divide{};
    Liquid liquid{};
    Strata strata{};
};
} // namespace filter_detail

class Filters {
public:
    explicit Filters(int kind) noexcept : product(kind) {
        if (kind == 19) set(0, .54f, .42f, .63f, .46f, .14f);
        else if (kind == 20) set(0, .55f, .47f, .24f, .50f, .18f);
        else set(0, .63f, .34f, .74f, .57f, .13f);
    }
    void reset() noexcept { channels = {}; }
    void set(int mode, float a, float b, float c, float d, float x) noexcept {
        using filter_detail::unit;
        panel = {mode, unit(a), unit(b), unit(c), unit(d), unit(x)};
        if (product == 21) shelfPanel.set(panel);
    }
    void tick(float& l, float& r) noexcept {
        l = process(channels[0], l);
        r = process(channels[1], r);
    }
private:
    const int product;
    filter_detail::Controls panel{};
    filter_detail::ShelfPanel shelfPanel{};
    std::array<filter_detail::Channel,2> channels{};

    float process(filter_detail::Channel& channel, float audio) const noexcept {
        const double in = filter_detail::toVolts(audio);
        double v = 0.;
        if (product == 19) v = channel.divide.run(panel, in);
        else if (product == 20) v = channel.liquid.run(panel, in);
        else if (product == 21) v = channel.strata.run(shelfPanel, in);
        return static_cast<float>(v * .2);
    }
};
} // namespace dapres
