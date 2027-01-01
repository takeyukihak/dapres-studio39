// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <array>
#include <cmath>
#include <cstdint>
namespace rack::direct {
// Compile once per edit. Sum in the graph's source-key and port order,
// round at the jack and keep an unplugged cable distinct from zero gain.
struct Wiring {
    struct Inlet {
        struct Tap {double amount{};unsigned lane{};};
        std::array<Tap,9> taps{};
        unsigned count=0;
        bool add(unsigned lane,double amount) noexcept {
            if(lane>=taps.size()||count>=taps.size()||!(std::abs(amount)<=1.))return false;
            unsigned i=0;
            while(i<count&&taps[i].lane<lane)++i;
            if(i<count&&taps[i].lane==lane)return false;
            for(unsigned j=count;j>i;--j)taps[j]=taps[j-1];
            taps[i]={amount,lane};++count;
            return true;
        }
        template<class Read> float sample(Read read)const noexcept {
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
            double v=0;
            for(unsigned j=0;j<count;++j)v+=read(taps[j].lane)*taps[j].amount;
            return float(v);
        }
    };
    Inlet pitch,strum,left,right;
    std::array<unsigned,7> triggers{};
    unsigned lag=0;
    static Wiring initial() noexcept {
        Wiring w;
        w.pitch.add(1,.55);w.strum.add(5,1.);
        w.triggers[5]=12;
        w.left.add(7,1.);w.right.add(8,1.);
        return w;
    }
    bool complete() const noexcept {return strum.count&&left.count&&lag<=48;}
    template<class Map>
    void excite(const Map& clocks,float* volts,float* gate,float* prior) const noexcept {
        // Resonance reads pitch only at the start of each 24-sample
        // half, but strum detects edges at every sample.
        for(unsigned i=0;i<48;i+=24)
            volts[i]=pitch.sample([&](unsigned p){return clocks.voltage(p,i);});
        for(unsigned i=0;i<lag;++i)gate[i]=prior[48-lag+i];
        for(unsigned i=0;i<48;++i){
            prior[i]=strum.sample([&](unsigned p){return clocks.voltage(p,i);});
            if(i+lag<48)gate[i+lag]=prior[i];
        }
    }
    template<class Map,class Plate>
    void feed(const Map& clocks,const Plate& plate,float* a,float* b) const noexcept {
        for(unsigned i=0;i<48;++i){
            const auto read=[&](unsigned lane)->double{
                if(lane<7)return clocks.voltage(lane,i);
                const float x=lane==7?plate.left[i]:plate.right[i];
                return std::isfinite(x)?double(float(5.*x)):0.;
            };
            a[i]=left.sample(read);
            b[i]=right.count?right.sample(read):a[i];
        }
    }
};
}
