// SPDX-License-Identifier: GPL-3.0-or-later
// D’APRÈS / Resonance 17 / Slack. C++17 port, 2026-12-29.
// Based on Takeyuki Hakozaki's Studio 30 studio/slack.js and stereo monitor
// in studio/engine.js. See README.md, reference/slack.js and COPYING.txt.
// This independent resonator keeps the D’APRÈS contact model at 48 kHz.
#pragma once
#include <array>
#include <cmath>
#include <limits>

namespace dapres {

class Slack final {
public:
    static constexpr unsigned sampleRate = 48000;
    static constexpr unsigned polyphony = 4;
    Slack() noexcept { reset(); }

    // Clear the physical state, pending impulses and counters, retaining knobs.
    void reset() noexcept {
        voices_ = {};
        next_ = 0;
        count_ = 0;
        plate_ = fitting_ = 0;
        dcLeft_ = dcRight_ = bend_ = 0;
        gap_ = -1.0;
        retune_ = false;
    }

    void set(float structure, float brightness, float damping, float position) noexcept {
        const double s = unit(structure);
        if (structure_ != s) {
            structure_ = s;
            opening_ = .012 + 1.9 * std::pow(s, 1.72);
        }
        const double b = unit(brightness), d = unit(damping), p = unit(position);
        if (hard_ != b || sustain_ != d || position_ != p) {
            hard_ = b;
            sustain_ = d;
            position_ = p;
            retune_ = true;
        }
    }

    void setPitchBend(float semitones) noexcept {
        if (!std::isfinite(semitones)) semitones = 0.f;
        const double bend = semitones < -96.f ? -96.f : (semitones > 96.f ? 96.f : semitones);
        if (bend_ != bend) { bend_ = bend; retune_ = true; }
    }

    // The host calls noteOn at the exact sample of the MIDI event. Impulses
    // reside on individual bodies so simultaneous notes can all speak.
    void noteOn(int midi, float velocity) noexcept {
        if (midi < 0 || midi > 127 || unit(velocity) == 0) return;
        Body& body = voices_[next_];
        next_ = (next_ + 1) % polyphony;
        body.note = midi;
        body.force = unit(velocity);
        body.dirty = true;
    }
    void noteOff(int /*midi*/) noexcept {} // A released striker leaves the body ringing.
    float plateSignal() const noexcept { return plate_; }
    float fittingSignal() const noexcept { return fitting_; }
    unsigned contacts() const noexcept { return count_; }

    // Single-consumer DSP. Use one instance per track, on the audio thread.
    void render(float& left, float& right) noexcept {
        if (gap_ < 0) gap_ = opening_;
        gap_ += .01 * (opening_ - gap_);
        double plateOut = 0, fittingOut = 0;
        for (Body& b : voices_) {
            if (b.note < 0) continue;
            if (retune_ || b.dirty) {
                b.tune(b.note + bend_, position_, hard_, sustain_);
                b.dirty = false;
            }
            if (b.frame(gap_, plateOut, fittingOut) && count_ < (std::numeric_limits<unsigned>::max)())
                ++count_;
        }
        retune_ = false;
        // Match the Float32Array between the model and Studio 30 monitor.
        const double odd  = static_cast<float>(.94 * std::tanh(.84 * plateOut));
        const double even = static_cast<float>(.94 * std::tanh(1.5 * fittingOut));
        plate_ = static_cast<float>(odd);
        fitting_ = static_cast<float>(even);
        left  = monitor(odd + .52 * even, dcLeft_);
        right = monitor(.83 * odd + .95 * even, dcRight_);
    }

private:
    static double unit(double x) noexcept {
        if (!std::isfinite(x) || x <= 0) return 0;
        return x >= 1 ? 1 : x;
    }
    static float monitor(double x, double& dc) noexcept {
        dc += .0013 * (x - dc);
        if (std::abs(dc) < 1e-45) dc = 0;
        return static_cast<float>(.58 * std::tanh(.66 * (x - dc)));
    }

    struct Body {
        static constexpr int modes = 11, plate = 7;
        static constexpr double pi = 3.14159265358979323846;
        static constexpr double ratio[modes] = {1,2.18,3.93,6.31,9.82,15.16,22.21, .37,3.36,8.53,17.87};
        static constexpr double strike[plate] = {1,.42,-.32,.25,-.16,.12,.09};
        static constexpr double pickup[modes] = {.82,.55,-.48,.38,.3,-.27,.26, .14,.83,-.79,.60};
        using Row = std::array<double, modes>;
        Row u{}, v{}, cosw{}, sinw{}, k{}, kx{}, hammer{};
        int note = -1;
        bool dirty = false;
        double force = 0, energy = 0, bounce = 0;

        void tune(double pitch, double position, double hard, double sustain) noexcept {
            const double raw = 440 * std::exp2((pitch - 69) / 12);
            const double f = raw > 9200 ? 9200 : (raw < 18 ? 18 : raw);
            const double life = .008 * std::exp2(8.4 * sustain);
            const double point = .035 + .93 * position;
            double inverseMass = 0;
            for (int j = 0; j < modes; ++j) {
                const double hz = f * ratio[j];
                const double band = unit((20200 - hz) / 6000);
                const double w = (hz < 20200 ? hz : 20200) * pi / 24000;
                const double loss = j < plate ? (1 + .058*j*j*(2.8 - 2.5*hard)) / life :
                    j == plate ? 1 / (.007 + .018*sustain) :
                    (1 + .32*(j-8)) / (.005 + .045*hard*hard + .012*sustain);
                const double fade = std::exp(-loss / sampleRate) * (.92 + .08*band);
                cosw[j] = std::cos(w) * fade;
                sinw[j] = std::sin(w) * fade;
                hammer[j] = j < plate ? strike[j]*band*std::exp(-.68*j*(1-hard)) : 0;
                const double shape = j < plate ? std::sin((j+1)*pi*point) / (1 + .18*j) :
                    j == plate ? -3.6 : -1.85*(.18+.82*hard)*std::exp(-.86*(j-8)*(1-hard));
                k[j] = band * shape;
                kx[j] = k[j] / ratio[j];
                inverseMass += k[j] * k[j];
            }
            bounce = (1.36 + .57*hard) / inverseMass;
        }

        bool frame(double gap, double& body, double& metal) noexcept {
            const double excitation = force / (1 + .12*energy*energy);
            force = 0;
            double travel = 0, speed = 0;
            energy = 0;
            for (int j = 0; j < modes; ++j) {
                const double x = u[j], y = v[j] + excitation * hammer[j];
                const double a = cosw[j]*x + sinw[j]*y;
                const double b = cosw[j]*y - sinw[j]*x;
                // Quiet partials are flushed before they become subnormals.
                u[j] = std::abs(a) < 1e-70 ? 0 : a;
                v[j] = std::abs(b) < 1e-70 ? 0 : b;
                travel += a * kx[j];
                speed += b * k[j];
                energy += a*a + b*b;
            }
            if (energy < 1e-96) {
                u.fill(0); v.fill(0); energy = 0; note = -1;
                return false;
            }
            double impulse = 0;
            if ((travel > gap && speed > 0) || (travel < -gap && speed < 0)) {
                impulse = speed * bounce;
                for (int j = 0; j < modes; ++j) v[j] -= impulse * k[j];
            }
            double l = 0, r = 0;
            for (int j = 0; j < plate; ++j) l += pickup[j] * u[j];
            for (int j = plate; j < modes; ++j) r += pickup[j] * u[j];
            body += l; metal += r;
            return std::abs(impulse) > 1e-8;
        }
    };

    std::array<Body, polyphony> voices_{};
    unsigned next_ = 0, count_ = 0;
    float plate_ = 0, fitting_ = 0;
    bool retune_ = false;
    double structure_ = .31f, hard_ = .66f, sustain_ = .62f, position_ = .30f;
    double opening_ = .012 + 1.9*std::pow(structure_, 1.72);
    double dcLeft_ = 0, dcRight_ = 0, bend_ = 0, gap_ = -1;
};

} // namespace dapres
