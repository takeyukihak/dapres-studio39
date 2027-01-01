// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Voice.h"
#include <atomic>
#include <cstdint>
#include <memory>
namespace rack::direct {
// The host owns this renderer. Until an edit changes the patch, render
// the connected instruments directly from the incoming transport and notes.
// Both paths retain the same time base. The graph worker continues to own
// the interactive patch, the displays, edits and the independent bounce.
struct Playback {
    Starter source;
    Keys busKeys;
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
            if(route.network.multiMidi){
                busKeys.reset();
                busKeys.play(route.running);
            }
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
    // A single commit covers the audio boundary, direct queue and MIDI
    // identity. A graph-only edit changes the identity without consuming
    // a profile slot. The audio consumer never waits for the editor.
    using Position=std::uint64_t;
    static_assert(std::atomic<Position>::is_always_lock_free&&sizeof(unsigned)==4);
    static constexpr unsigned graphOnly=1u<<26,countMask=graphOnly-1;
    static constexpr unsigned currentShift=27,heldShift=29,reading=1u<<31;
    struct Notice { unsigned long long recall=0; unsigned order=0; };
    std::array<Notice,3> notices{};
    alignas(64) std::atomic<Position> published{0};
    std::atomic<unsigned> consumed{0};
    // Pin the current stamp until the next event on this single audio
    // thread. The next successful editor commit records which slot was
    // pinned. Later edits must leave that slot alone until a new pin.
    Notice midiNotice() noexcept {
        const unsigned word=unsigned(published.fetch_or(reading,std::memory_order_acq_rel));
        return notices[(word>>currentShift)&3u];
    }
    unsigned boundary() const noexcept {
        return unsigned(published.load(std::memory_order_acquire)>>32);
    }
    // Audio thread only. Advancing the boundary also fixes the last
    // edit eligible for this tick. A later edit may arrive before render.
    Position admission=0;
    bool admitted=false;
    void cancelAdmission() noexcept {admitted=false;}
    void admit() noexcept {
        admission=published.fetch_add(Position{1}<<32,std::memory_order_acq_rel);
        admitted=true;
    }
    // An unsupported routing or action breaks the link to the interactive
    // graph. Only an explicit complete restore in the new era can resume.
    std::atomic<unsigned> changed{0};
    unsigned accepted=0,receiverOrder=0;
    bool retire=false;
    std::array<long long,slots> stamp{};
    unsigned long long loaded=0;
    bool ready() const noexcept {
        return active&&!(published.load(std::memory_order_acquire)&graphOnly)&&
            accepted==changed.load(std::memory_order_acquire);
    }
    bool post(const Profile* plan,unsigned at,unsigned long long recall=0,unsigned order=0,
              bool timed=false,unsigned long long previousRecall=0) noexcept {
        auto cursor=published.load(std::memory_order_acquire);
        if(timed&&unsigned(cursor>>32)!=at)return false;
        const auto word=unsigned(cursor);
        const auto w=word&countMask;
        const unsigned current=(word>>currentShift)&3u;
        const unsigned held=(word&reading)?current:((word>>heldShift)&3u);
        unsigned nextSlot=0;
        while(nextSlot==current||nextSlot==held)++nextSlot;
        notices[nextSlot]={recall?recall:previousRecall,order};
        const auto depth=(w-consumed.load(std::memory_order_acquire))&countMask;
        const bool direct=plan&&(!plan->network.enabled()||rack)&&
            depth<(recall?updates.size():editLimit);
        if(direct)
            updates[w%updates.size()]={*plan,at,recall,changed.load(std::memory_order_relaxed),order};
#if defined(RACK_BEFORE_COMMIT)
        RACK_BEFORE_COMMIT();
#endif
        // A failed publication leaves the previous renderer intact.
        // The graph-only bit remains set until a later direct post.
        const unsigned low=((w+unsigned(direct))&countMask)|(direct?0u:graphOnly)|
            (nextSlot<<currentShift)|(held<<heldShift);
        const auto next=(cursor&0xffffffff00000000ULL)|low;
        if(!published.compare_exchange_strong(cursor,next,std::memory_order_acq_rel))return false;
        if(!direct){
#if defined(RACK_AFTER_GRAPH_COMMIT)
            RACK_AFTER_GRAPH_COMMIT();
#endif
            changed.fetch_add(1,std::memory_order_release);
        }
        return true;
    }
    void configure(unsigned boundary) noexcept {
        unsigned r=consumed.load(std::memory_order_relaxed);
        const bool fixed=admitted&&unsigned(admission>>32)==boundary;
        cancelAdmission();
        const unsigned word=unsigned(fixed?admission:published.load(std::memory_order_acquire));
        const unsigned w=word&countMask;
        const bool detached=word&graphOnly;
        // A direct commit follows the last graph-only transition. Its
        // era is stable until this consumer releases the pending slots.
        // A fresh changed load could instead belong to the next tick.
        const auto era=fixed?(r==w?accepted:updates[(w-1u)%updates.size()].era)
                            :changed.load(std::memory_order_acquire);
        if(detached||era!=accepted)active=false;
        if(r==w)return;
        const auto prior=loaded;
        while(r!=w){
            const auto& u=updates[r%updates.size()];
            if(boundary-u.boundary>0x7fffffffu)break;
            if(!detached&&u.era==era){
                if(u.recall){
                    loaded=u.recall;active=true;accepted=era;disconnected=false;
                }else if(u.plan.network.keys!=route.network.keys||u.plan.network.panel!=route.network.panel||
                         u.plan.network.multiMidi!=route.network.multiMidi){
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
                    else if(route.network.multiMidi&&busKeys.play(route.running))rack->multi.clearHost();
                }
            }
            r=(r+1u)&countMask;
        }
        // Reset the voices once, even if several restores were coalesced.
        // Keep the delayed output from before this boundary intact.
        if(loaded!=prior)clearVoices();
        consumed.store(r,std::memory_order_release);
    }
    long long end=0;
    bool active=true;
    void invalidate() noexcept {
        published.fetch_or(graphOnly,std::memory_order_acq_rel);
        changed.fetch_add(1,std::memory_order_release);
    }
    void reset() noexcept {
        cancelAdmission();
        active=!disconnected&&!(published.load(std::memory_order_acquire)&graphOnly)&&
            accepted==changed.load(std::memory_order_acquire);
        stamp.fill(0);
        if(active)clearVoices();
        end=0;
    }
    // The graph did not accept this tick and no direct profile covered
    // it. Leave a later recall queued for the next input boundary. Only
    // the host clock advances here, never the newly restored voices.
    void skipUncovered(long long tick) noexcept {
        cancelAdmission();
        active=false;
        if(tick>=0&&tick==end)++end;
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
        E releases[16]{};
        if(panic){
            for(unsigned i=0;i<16;i++){
                releases[i].status=static_cast<unsigned char>(176+i);
                releases[i].a=120;
            }
            raw=releases;count=16;
        }
        if(route.network.enabled()){
            const auto tempo=route.sync&&bpm>0&&std::isfinite(bpm)?std::clamp(double(bpm),1.,999.):0.;
            rackDirty=true;
            bool running=transport||route.running;
            double level=route.volume;
            if(route.network.multiMidi){
                auto& multi=rack->multi;
                const auto state=busKeys.advance(raw,count,transport,&multi);
                if(state.resetGain)rack->gain=0.;
                running=state.run;
                level*=state.fade;
            }
            active=rack->render(route.network,audio[slot].data(),running,tempo,level);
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
    const float* pairAt(long long n) const noexcept {
        return audio[(n/48)%slots].data()+(n%48)*2;
    }
    float at(long long n,int c) const noexcept {return pairAt(n)[c];}
};
}
