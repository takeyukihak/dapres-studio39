// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <array>
#include <algorithm>
#include <cstdint>
#include <type_traits>

namespace rack::direct {
// Rings on the default rack receives the last key still held on any channel.
// A released note keeps its pitch and bend until the next transport start.
class Keys {
    struct Key {
        std::int16_t previous=-1, next=-1;
        std::int8_t velocity=0;
    };
    std::array<Key,2048> down{};
    std::array<double,16> bend{};
    std::array<bool,16> pedal{};
    int last=-1, sounding=-1, channel=-1, tail=0;
    bool transport=false, local=false, playing=false, manual=false, forced=false;
    bool start() noexcept {
        if(!manual||last>=0)return false;
        manual=false;sounding=channel=-1;
        pedal.fill(false);bend.fill(0);
        return true;
    }
    void erase(int id) noexcept {
        auto& key=down[id];
        if(!key.velocity)return;
        if(key.previous>=0)down[key.previous].next=key.next;
        if(key.next>=0)down[key.next].previous=key.previous;
        else last=key.previous;
        key=Key{};
    }
    void event(int kind,int ch,int a,int b,bool& resetGain) noexcept {
        const int id=ch*128+a;
        const int previous=last<0?-1:last&127;
        const bool on=kind==144 && b;
        if(kind==224){
            bend[ch]=(a+128*b-8192)/4096.0;
            return;
        }
        if(on){
            erase(id);
            auto& key=down[id];
            key.velocity=static_cast<std::int8_t>(b);
            key.previous=static_cast<std::int16_t>(last);
            if(last>=0)down[last].next=static_cast<std::int16_t>(id);
            last=id;manual=true;
        }else if(kind==128||kind==144){
            if(pedal[ch]){
                if(down[id].velocity>0)down[id].velocity=-down[id].velocity;
            }else erase(id);
        }else if(kind==176 && (a==64||a==121)){
            if(a==121)bend[ch]=0;
            pedal[ch]=(a==64&&b>=64);
            if(!pedal[ch])for(int i=128*ch;i<128*(ch+1);++i)
                if(down[i].velocity<0)erase(i);
        }else if(kind==176 && (a==120||a==123)){
            pedal[ch]=false;
            for(int i=128*ch;i<128*(ch+1);++i)erase(i);
            if(a==120 && last<0 && (channel<0||channel==ch)){
                tail=0;resetGain=true;
            }
        }else return;
        if(last>=0){
            sounding=last&127;channel=last>>7;
            if(manual&&(on||sounding!=previous))forced=true;
        }else if(previous>=0 && !(kind==176&&a==120))tail=1200;
    }
public:
    struct State {
        double note=46.0;
        bool strike=false,run=false,resetGain=false;
        double fade=0.0;
    };
    void reset() noexcept {*this=Keys{};}
    // Changing the destination retires notes but keeps the transport
    // and the previous audio state for this interval's gain transition.
    void clearReceiver() noexcept {
        down.fill(Key{});pedal.fill(false);bend.fill(0);
        last=sounding=channel=-1;tail=0;
        manual=false;forced=false;
    }
    // Play and the host have independent start edges. A panel Stop
    // retires the previous release, even with both edits in one tick.
    bool play(bool enabled) noexcept {
        if(enabled==local)return false;
        local=enabled;
        if(local)return start();
        tail=0;
        return false;
    }
    template<class Event>
    State step(const Event* events,unsigned count,bool running) noexcept {
        return advance(events,count,running,static_cast<void*>(nullptr));
    }
    template<class Event,class Receiver>
    State advance(const Event* events,unsigned count,bool running,Receiver* receiver) noexcept {
        State out;
        if(!transport&&running&&start()){
            if constexpr(!std::is_void_v<Receiver>)receiver->clearHost();
        }
        transport=running;
        // Suppress only attacks cancelled within this same render interval.
        std::array<unsigned,16> cancelled{};
        if constexpr(std::is_void_v<Receiver>)for(unsigned i=1;i<count;++i){
            const auto& e=events[i];
            const int a=e.a&127;
            if((e.status&240)==176 && (a==120||a==123))cancelled[e.status&15]=i;
        }
        for(unsigned i=0;i<count;++i){
            const auto& e=events[i];
            const int kind=e.status&240,ch=e.status&15,a=e.a&127,b=e.b&127;
            if constexpr(std::is_void_v<Receiver>){
                if(kind==144&&b&&i<cancelled[ch])continue;
            }else{
                // The MIDI receiver needs every event in order, even if
                // an attack is cancelled in the same control interval.
                receiver->input(kind,ch,a,b,pedal[ch]);
            }
            event(kind,ch,a,b,out.resetGain);
        }
        out.run=running||local||last>=0||tail>0;
        if(!out.run){
            if(playing)out.resetGain=true;
            playing=false;
            return out;
        }
        playing=true;
        out.strike=forced;forced=false;
        if(sounding>=0)out.note=std::clamp(sounding+bend[channel],12.0,105.0);
        out.fade=running||local||last>=0?1.0:std::min(1.0,tail/100.0);
        if(tail>0)--tail;
        return out;
    }
};
}
