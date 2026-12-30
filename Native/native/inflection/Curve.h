// SPDX-License-Identifier: GPL-3.0-or-later
// D’APRÈS / Inflection 29. C++17 port, 2026-12-29.
// Source: Takeyuki Hakozaki, Studio 30 studio/inflection-core.js.
// Implements the original eight-point curve. Transport belongs to the host.
#pragma once
#include <array>
#include <cmath>

namespace dapres {
class Curve final {
public:
    using Row = std::array<double, 8>;
    using Score = std::array<double, 32>;
    static constexpr int points = 8;
    static constexpr double minSpacing = .047;
    Row h{}, t{}, accent{};
    std::array<int, 8> notes{};
    std::array<bool, 8> fired{};
    std::array<double, 9> b{}, floor{}, gap{};
    std::array<bool, 9> split{};
    int count = 0, root = 43, span = 12, period = 0;
    double art = .50, bpm = 104.0, rise = 0, fall = 0, rest = 0;

    Curve() noexcept { preset(0); }

    // Articulation is normalised. The browser stored the presets as percentages.
    void preset(int index) noexcept {
        switch (index) {
        case 1: // Breath
            set({.13,.61,.91,1,.89,.67,.39,.12}, {.042,.10,.19,.27,.39,.54,.73,.91}, 0,68,50,0);
            break;
        case 2: // Skipping
            set({1,.19,.61,0,.72,.41,.92,0}, {.046,.123,.32,.45,.568,.69,.76,.89}, .87,126,39,19);
            break;
        case 3: // Across
            set({.42,.76,.92,.35,.48,1,.15,.53}, {.072,.21,.36,.48,.608,.72,.824,.934}, .62,83,45,17);
            break;
        default: // Folds
            set({1,.76,.41,.89,.71,.20,.82,.53}, {.0625,.1875,.3125,.4375,.5625,.6875,.8125,.9375}, .50,104,43,12);
            break;
        }
    }

    void set(const Row& heights, const Row& times, double articulation, double tempo,
             int rootNote, int spanSemitones) noexcept {
        // Copy before repair so callers may use this curve's own rows.
        const Row hh = heights, tt = times;
        for (int i=0; i<points; ++i) {
            h[i] = finiteUnit(hh[i]);
            const double req = std::isfinite(tt[i]) ? tt[i] : (i+.5)/points;
            const double lo = i ? t[i-1]+minSpacing : .024;
            const double hi = .976 - (points-1-i)*minSpacing;
            t[i] = req > hi ? hi : (req < lo ? (lo > hi ? hi : lo) : req);
        }
        root = rootNote < 30 ? 30 : (rootNote > 54 ? 54 : rootNote);
        span = spanSemitones < 0 ? 0 : (spanSemitones > 24 ? 24 : spanSemitones);
        bpm = std::isfinite(tempo) ? clamp(tempo,30,240) : 104;
        period = static_cast<int>(std::round(240000.0 / bpm));
        reshape(articulation);
    }

    void reshape(double articulation) noexcept {
        art = finiteUnit(articulation);
        count = 0;
        b[0]=0; b[points]=1;
        floor[0]=floor[points]=0;
        split[0]=split[points]=true;
        gap[0]=0;
        for (int i=1; i<points; ++i) {
            b[i]=(t[i-1]+t[i])*.5;
            const double delta=std::abs(h[i-1]-h[i]);
            const double cut=(h[i-1]==0 || h[i]==0) ? 0 : clamp(.94-1.04*delta,.16,.94);
            split[i]=art>=cut;
            if (split[i]) floor[i]=0;
            else {
                const double q=art/cut;
                floor[i]=.5*(h[i-1]+h[i])*(1-ease(q*q*q));
            }
        }
        for (int i=0,j; i<points; i=j) {
            double peak=h[i];
            for (j=i+1; j<points && !split[j]; ++j)
                if (h[j]>peak) peak=h[j];
            const int note=root+static_cast<int>(std::round(peak*span));
            if (peak>0) ++count;
            for (int k=i;k<j;++k) {
                notes[k]=note;
                accent[k]=peak;
                fired[k]=k==i && peak>0;
            }
        }
        rise=1-.957*art*art;
        fall=1-.924*art*art;
        rest=.19*art*art;
        for (int j=1; j<=points; ++j) {
            const double half=b[j]-t[j-1];
            gap[j]=split[j] ? clamp(2/(half*period),rest,.22) : 0;
        }
    }

    int segment(double x) const noexcept {
        int i=0;
        while (i<points-1 && x>=b[i+1]) ++i;
        return i;
    }
    double at(double x) const noexcept { return at(x,segment(x)); }
    double at(double x, int i) const noexcept {
        if (!std::isfinite(x) || x<0 || x>1 || i<0 || i>=points) return 0;
        const bool approaching=x<t[i];
        const int j=approaching ? i : i+1;
        const double u=(x-b[j])/(t[i]-b[j]);
        const double denom=1-gap[j] < fall ? 1-gap[j] : fall;
        const double q=approaching ? u/rise : (u-gap[j])/denom;
        return floor[j]+(h[i]-floor[j])*ease(clamp(q,0,1));
    }
    bool gate(double x) const noexcept { return gate(x,segment(x)); }
    bool gate(double x, int i) const noexcept {
        if (!std::isfinite(x) || x<0 || x>1 || i<0 || i>=points) return false;
        return h[i]>0 && (!split[i+1] || x < b[i+1]-gap[i+1]*(b[i+1]-t[i]));
    }
    Score score() const noexcept {
        Score out{};
        for (int i=0; i<32; ++i) {
            double sum=0;
            for (int k=0; k<12; ++k) sum+=at((i+(k+.5)/12)/32);
            out[i]=sum/12;
        }
        return out;
    }

private:
    static double clamp(double x,double lo,double hi) noexcept {
        return x<lo ? lo : (x>hi ? hi : x);
    }
    static double finiteUnit(double x) noexcept {
        return std::isfinite(x) ? clamp(x,0,1) : 0;
    }
    static double ease(double x) noexcept { return x*x*(3-2*x); }
};
} // namespace dapres
