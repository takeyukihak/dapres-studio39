#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>

// Monophonic last-note priority. Each channel/key pair has its own slot.
// The most recently pressed key is the head of an intrusive list. No heap,
// sorting, or unbounded queue in the audio callback. A channel reset scans
// only that channel's 128 keys. Accord's lower-zone MPE uses its own path.
class MonoKeys {
    struct Key {
        int16_t older=-1, newer=-1;
        uint16_t presses=0;
        uint8_t velocity=0;
    };
    struct Channel {
        int wheel=0;
        bool pedal=false;
    };
    std::array<Key,16*128> keys{};
    std::array<Channel,16> channels{};
    int current=-1;
    void remove(int i) noexcept {
        auto& k=keys[i];
        if (!k.velocity) return;
        if (k.older>=0) keys[k.older].newer=k.newer;
        if (k.newer>=0) keys[k.newer].older=k.older;
        else current=k.older;
        k=Key{};
    }
    void releaseChannel(int ch, bool all) noexcept {
        for(int i=ch*128;i<(ch+1)*128;++i)
            if(all || !keys[i].presses) remove(i);
    }
public:
    void reset() noexcept {
        keys.fill(Key{});
        channels.fill(Channel{});
        current=-1;
    }
    bool down() const noexcept { return current>=0; }
    int note() const noexcept { return down() ? current%128 : -1; }
    float velocity() const noexcept { return down() ? keys[current].velocity/127.f : 0.f; }
    float pitch() const noexcept {
        if(!down()) return -1.f;
        const int wheel=channels[current/128].wheel;
        return std::clamp(note()+2.f*wheel/(wheel>=0?8191.f:8192.f),0.f,127.f);
    }
    struct Change { bool trigger=false, mute=false; };
    Change midi(int status,int a,int b) noexcept {
        if(status<128 || status>=240 || a<0 || a>127 || b<0 || b>127) return {};
        const int ch=status&15, type=status&240, i=ch*128+a, before=current;
        auto& c=channels[ch];
        auto& k=keys[i];
        if(type==144 && b){
            const auto count=std::min(65535,int(k.presses)+1);
            remove(i);
            k.presses=uint16_t(count);
            k.velocity=uint8_t(b);
            k.older=int16_t(current);
            if(current>=0)keys[current].newer=int16_t(i);
            current=i;
            return {true,false};
        }
        if(type==128 || type==144){
            if(k.presses && !--k.presses && !c.pedal) remove(i);
        }else if(type==224){
            c.wheel=a+128*b-8192;
        }else if(type==176){
            if(a==64){
                if(c.pedal && b<64) releaseChannel(ch,false);
                c.pedal=b>=64;
            }else if(a==121){
                c=Channel{};
                releaseChannel(ch,false);
            }else if(a==120 || a>=123){
                // Panic must not leave the local pedal latched on stop.
                c.pedal=false;
                releaseChannel(ch,true);
            }
        }
        return {current!=before && down(),type==176 && a==120 && before>=0 && before/128==ch};
    }
};

// Preserve both the reference 48 kHz coefficients and their time constants.
inline float gainCoefficient(float reference,double rate) noexcept {
    return rate==48000. ? reference : float(-std::expm1(std::log1p(-double(reference))*48000./rate));
}
