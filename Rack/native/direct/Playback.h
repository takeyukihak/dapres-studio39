// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Voice.h"
#include <atomic>
#include <memory>
namespace rack::direct {
// The host owns this renderer. Until an edit changes the patch, render
// the connected instruments directly from the incoming transport and notes.
// Both paths retain the same time base. The graph worker continues to own
// the interactive patch, the displays, edits and the independent bounce.
struct Playback {
    Starter source;
    // Build the bank before any host callbacks or project restores.
    // Hosts can load projects on a thread other than the editor thread.
    std::unique_ptr<Network> rack;
    Profile route{};
    bool dirty=false,rackDirty=false,disconnected=false;
    Playback() {
        try{rack=std::make_unique<Network>();}
        catch(...){/* Leave the starter and graph worker available. */}
    }
    void clearVoices() noexcept {
        // A restore may immediately follow construction or prepare.
        // Preserve the newly configured profile, avoiding a second
        // copy of pristine sound state on the first host callback.
        if(route.network.enabled()){
            if(rackDirty||!rack->good()){rack->reset();rackDirty=false;}
        }else if(dirty||!source.good()){source.reset();dirty=false;}
    }
    static constexpr int slots=256;
    std::array<std::array<float,96>,slots> audio{};
    // One serialized edit producer, one audio consumer. Never read a
    // partially written profile, and never wait for an edit on the host.
    struct Update { Profile plan; unsigned boundary=0; unsigned long long recall=0; unsigned era=0,order=0; };
    static constexpr unsigned editLimit=128;
    // Keep the original edit limit. Reserve the second half for complete
    // restores and retain power-of-two indexing across counter wrap.
    std::array<Update,2*editLimit> updates{};
    std::atomic<unsigned> published{0},consumed{0};
    // An unsupported routing or action breaks the link to the interactive
    // graph. Only an explicit complete restore in the new era can resume.
    std::atomic<unsigned> changed{0};
    unsigned accepted=0,receiverOrder=0;
    bool retire=false;
    std::array<long long,slots> stamp{};
    unsigned long long loaded=0;
    void post(const Profile* plan,unsigned boundary,unsigned long long recall=0,unsigned order=0) noexcept {
        if(!plan||(plan->network.enabled()&&!rack)){invalidate();return;}
        auto w=published.load(std::memory_order_relaxed);
        if(w-consumed.load(std::memory_order_acquire)>=(recall?updates.size():editLimit)){invalidate();return;}
        updates[w%updates.size()]={*plan,boundary,recall,changed.load(std::memory_order_relaxed),order};
        published.store(w+1,std::memory_order_release);
    }
    void configure(unsigned boundary) noexcept {
        unsigned r=consumed.load(std::memory_order_relaxed);
        const unsigned w=published.load(std::memory_order_acquire);
        const auto prior=loaded;
        const auto era=changed.load(std::memory_order_acquire);
        if(era!=accepted)active=false;
        while(r!=w){
            const auto& u=updates[r%updates.size()];
            if(boundary-u.boundary>0x7fffffffu)break;
            if(u.era==era){
                if(u.recall){
                    loaded=u.recall;active=true;accepted=era;disconnected=false;
                }else if(u.plan.network.keys!=route.network.keys||u.plan.network.panel!=route.network.panel){
                    // A different set of oscillators has different histories.
                    // Do not synthesize an edit as a fresh start.
                    active=false;disconnected=true;
                }
                if(active){
                    if(!u.plan.network.enabled()&&route.receive!=u.plan.receive){
                        receiverOrder=u.order;retire=true;
                    }
                    route=u.plan;
                    if(!route.network.enabled())source.configure(u.plan);
                }
            }
            ++r;
        }
        // Reset the voices once, even if several restores were coalesced.
        // Keep the delayed output from before this boundary intact.
        if(loaded!=prior)clearVoices();
        consumed.store(r,std::memory_order_release);
    }
    long long end=0;
    bool active=true;
    void invalidate() noexcept {changed.fetch_add(1,std::memory_order_release);}
    void reset() noexcept {
        active=!disconnected&&accepted==changed.load(std::memory_order_acquire);
        stamp.fill(0);
        if(active)clearVoices();
        end=0;
    }
    template<bool Ordered=false,class E>
    void render(unsigned boundary,long long tick,const E* raw,unsigned count,bool panic,float bpm,bool transport,
                unsigned long long receiver=0,bool offline=false,unsigned panicOrder=0) noexcept {
        configure(boundary);
        if(tick<0||tick!=end||count>64){active=false;return;}
        ++end;
        if(!active)return;
        const auto slot=tick%slots;
        stamp[slot]=0;
        if(receiver!=loaded){count=0;panic=false;}
        if constexpr(Ordered){
            // A destination change can occur between two events in a
            // single render interval. Match the graph's receiver boundary.
            if(retire){
                if(panic&&panicOrder-receiverOrder>0x7fffffffu){panic=false;count=0;}
                while(count&&raw->edit-receiverOrder>0x7fffffffu){++raw;--count;}
                retire=false;
            }
        }
        if(route.network.enabled()){
            // This graph is selected only with the MIDI receiver off.
            const auto tempo=route.sync&&bpm>0&&std::isfinite(bpm)?std::clamp(double(bpm),1.,999.):0.;
            rackDirty=true;
            active=rack->render(route.network,audio[slot].data(),transport||route.running,tempo,route.volume);
        }else if(panic){
            dirty=true;
            E releases[16]{};
            for(unsigned i=0;i<16;i++){
                releases[i].status=static_cast<unsigned char>(176+i);
                releases[i].a=120;
            }
            active=source.render(audio[slot].data(),releases,16,transport,bpm);
        }else{
            dirty=true;
            active=source.render(audio[slot].data(),raw,count,transport,bpm);
        }
        // The origin of a sample is fixed when it is rendered. A later
        // switch to offline rendering cannot discard the live prefix.
        if(active)stamp[slot]=offline?-end:end;
    }
    bool owns(long long tick) const noexcept {
        return tick>=0&&tick<end&&end-tick<=slots&&
            (stamp[tick%slots]==tick+1||stamp[tick%slots]==-tick-1);
    }
    bool live(long long tick)const noexcept {
        return tick>=0&&tick<end&&end-tick<=slots&&stamp[tick%slots]==tick+1;
    }
    float at(long long n,int c) const noexcept {
        return audio[(n/48)%slots][(n%48)*2+c];
    }
};
}
