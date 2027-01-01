// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Ensemble.h"
#if defined(RACK_INLINE_STARTER)
#include "direct/Playback.h"
#endif

#include <atomic>
#include <cstring>
#include <thread>
#include <mutex>
#include <deque>
#include <chrono>
#include <condition_variable>
#if defined(__APPLE__)
#include <pthread/qos.h>
#include <dispatch/dispatch.h>
#else
#include <cerrno>
#include <semaphore.h>
#endif
namespace rack {
// The audio callback never calls the VM. One worker owns the entire graph,
// even while no editor is alive. A host bounce waits for exact sample order.
template<class T, unsigned capacity> class Pipe {
    std::array<T,capacity> data{};
    alignas(64) std::atomic<unsigned> rd{0},wr{0};
public:
    unsigned queued()const{return wr.load(std::memory_order_acquire)-rd.load(std::memory_order_relaxed);}
    unsigned published()const{return wr.load(std::memory_order_acquire);}
    void startAt(unsigned cursor){
        rd.store(cursor,std::memory_order_relaxed);
        wr.store(cursor,std::memory_order_relaxed);
    }
    unsigned before(unsigned boundary)const{
        // Both cursors wrap. A future position is at most one pipe away.
        const unsigned distance=boundary-rd.load(std::memory_order_relaxed);
        return distance<=capacity?distance:0;
    }
    bool push(const T& t){
        auto w=wr.load(std::memory_order_relaxed);
        if(w-rd.load(std::memory_order_acquire)>=capacity)return false;
        data[w%capacity]=t;wr.store(w+1,std::memory_order_release);return true;
    }
    template<class Header> bool peekHeader(Header& out)const{
#if defined(RACK_BEFORE_PEEK)
        RACK_BEFORE_PEEK();
#endif
        auto r=rd.load(std::memory_order_relaxed);
        if(r==wr.load(std::memory_order_acquire))return false;
        out=static_cast<const Header&>(data[r%capacity]);return true;
    }
    bool peek(T& out)const{return peekHeader(out);}
    // Keep the slot until the consumer has finished copying its payload.
    template<class F> bool consume(F read){
        auto r=rd.load(std::memory_order_relaxed);
        if(r==wr.load(std::memory_order_acquire))return false;
        const T& item=data[r%capacity];
        read(item);
        rd.store(r+1,std::memory_order_release);return true;
    }
    bool pop(T& out){
        return consume([&](const T& item){out=item;});
    }
};
struct Event {
    unsigned char status,a,b;
    unsigned edit;
};
// One host interval admits at most 64 events. The same recovery packet
// can cross both queues, preserving the newest complete interval if the
// combined backlog exceeds 128. No allocation or waiting on the host.
struct Messages {
    static constexpr unsigned capacity=2*Machine::maxMessages;
    static_assert(16+Machine::maxMessages<=capacity);
    unsigned count=0,last=0;
    std::array<Event,capacity> events{};
    // Events can straddle a receiver edit in a partially filled tick,
    // in a blocked host queue, or after folding missed requests.
    void retire(unsigned boundary){
        unsigned first=0;
        while(first<count&&events[first].edit-boundary>0x7fffffffu)++first;
        if(!first)return;
        count-=first;last=std::min(last,count);
        for(unsigned i=0;i<count;++i)events[i]=events[first+i];
    }
    void release(unsigned edit){
        count=last=16;
        for(unsigned c=0;c<16;++c)events[c]={(unsigned char)(176+c),120,0,edit};
    }
    void append(const Event* src,unsigned n,unsigned newest){
        if(!n)return;
        if(count+n>capacity){
            release(src[n-1].edit);
            // A packet from a full input queue can itself span multiple
            // intervals. Never split its latest gesture to fit a release.
            if(count+n>capacity){src+=n-newest;n=newest;}
        }
        std::copy_n(src,n,events.begin()+count);
        count+=n;last=newest;
    }
    void fold(const Messages& next){
        append(next.events.data(),next.count,next.last);
    }
};
struct RequestHeader {
    unsigned generation=0,margin=10;
    long long tick=0;
    unsigned long long ticket=0,recall=0;
    bool running=false,offline=false,covered=false;
    float tempo=0;
};
struct Request:RequestHeader {Messages midi;};
struct Deferred : Messages {
    unsigned generation=0;
    unsigned long long recall=0;
};
struct Result {
    unsigned generation=0;
    long long tick=-1;
    float samples[96]{};
};
#if defined(RACK_INLINE_STARTER)
// A live tick is 1 ms. Keep the timing of directly played notes for
// edits and independent bounces, even when every tick has a different
// bend or tempo. The host never allocates or waits to publish a tick.
// One release publishes both the header and the complete MIDI range.
// No event can be reused until the consumer has copied the entire tick.
template<unsigned capacity> class History {
    using Cursor=std::uint64_t;
    static_assert(std::atomic<Cursor>::is_always_lock_free);
    static_assert(sizeof(unsigned)==4&&capacity>0&&!(capacity&(capacity-1)));
    static constexpr unsigned limit=capacity*8;
    static constexpr unsigned full=Messages::capacity;
    static constexpr unsigned space=capacity*full;
    static_assert(space&&!(space&(space-1))&&space<0x80000000u);
    static Cursor cursor(unsigned pos,unsigned events) noexcept {
        return (Cursor(events)<<32)|Cursor(pos);
    }
    static unsigned pos(Cursor c) noexcept {return unsigned(c);}
    static unsigned events(Cursor c) noexcept {return unsigned(c>>32);}
    struct Mark {
        RequestHeader header;
        static_assert(full<=65535);
        std::uint16_t count=0,last=0;
        unsigned first=0;
    };
    static unsigned used(const RequestHeader& h,unsigned count) noexcept {
        // Preserve the original limit on ordinary and offline packets.
        return h.covered&&!h.offline?count:full;
    }
    std::array<Mark,limit> marks{};
    std::array<Event,space> midi{};
    alignas(64) std::atomic<Cursor> rd{0};
    alignas(64) std::atomic<Cursor> wr{0};
    bool next(Request& out,Cursor& after) const noexcept {
        const auto r=rd.load(std::memory_order_relaxed);
        if(pos(r)==pos(wr.load(std::memory_order_acquire)))return false;
        const auto& m=marks[pos(r)%limit];
        static_cast<RequestHeader&>(out)=m.header;
        out.midi.count=m.count;
        out.midi.last=m.last;
        const unsigned head=events(r);
        for(unsigned i=0;i<m.count;++i)out.midi.events[i]=midi[(head+i)%space];
        after=cursor(pos(r)+1,head+used(m.header,m.count));
        return true;
    }
public:
    unsigned queued()const noexcept {
        return published()-pos(rd.load(std::memory_order_relaxed));
    }
    unsigned published()const noexcept {return pos(wr.load(std::memory_order_acquire));}
    void startAt(unsigned n) noexcept {
        rd.store(cursor(n,n),std::memory_order_relaxed);
        wr.store(cursor(n,n),std::memory_order_relaxed);
    }
    unsigned before(unsigned boundary)const noexcept {
        const unsigned distance=boundary-pos(rd.load(std::memory_order_relaxed));
        return distance<=limit?distance:0;
    }
    // Consumer only, after acquiring the logical publication.
    bool beginsAt(unsigned at)const noexcept {
        const auto r=rd.load(std::memory_order_relaxed);
        return pos(r)!=pos(wr.load(std::memory_order_acquire))&&marks[pos(r)%limit].first==at;
    }
    // Producer only. Even if the last slot has been consumed, only this
    // producer can overwrite it. Nothing is extended in place.
    bool continues(const Request& q,unsigned at)const noexcept {
        const auto w=wr.load(std::memory_order_relaxed);
        const auto& m=marks[(pos(w)-1)%limit];
        const auto& h=m.header;
        const auto span=at-m.first;
        if(!h.covered||h.offline||q.generation!=h.generation||q.margin!=h.margin||
           q.recall!=h.recall||q.running!=h.running||q.ticket!=h.ticket+span||
           q.tick<0||h.tick<0||q.tick-h.tick!=span||
           std::memcmp(&q.tempo,&h.tempo,sizeof(h.tempo))!=0||
           q.midi.count!=m.count||(m.count&&q.midi.last!=m.last))return false;
        for(unsigned i=0;i<m.count;++i){
            const auto& a=q.midi.events[i];
            const auto& b=midi[(events(w)-m.count+i)%space];
            if(a.status!=b.status||a.a!=b.a||a.b!=b.b||a.edit!=b.edit)return false;
        }
        return true;
    }
    bool push(const Request& q,direct::Playback* playback=nullptr,unsigned first=0) noexcept {
        const auto w=wr.load(std::memory_order_relaxed);
        const auto r=rd.load(std::memory_order_acquire);
        const unsigned count=q.midi.count;
        const unsigned head=events(w),n=used(q,count);
        if(pos(w)-pos(r)>=limit||count>full||head-events(r)>space-n){
            if(playback)playback->cancelAdmission();
            return false;
        }
        marks[pos(w)%limit]={q,std::uint16_t(count),std::uint16_t(count?q.midi.last:0),first};
        for(unsigned i=0;i<count;++i)midi[(head+i)%space]=q.midi.events[i];
        // A rejected request must never consume an edit boundary.
        if(playback)playback->admit();
        wr.store(cursor(pos(w)+1,head+n),std::memory_order_release);
        return true;
    }
    bool peekHeader(RequestHeader& out)const noexcept {
#if defined(RACK_BEFORE_PEEK)
        RACK_BEFORE_PEEK();
#endif
        const auto r=rd.load(std::memory_order_relaxed);
        if(pos(r)==pos(wr.load(std::memory_order_acquire)))return false;
        out=marks[pos(r)%limit].header;
        return true;
    }
    bool peek(Request& out)const noexcept {
#if defined(RACK_BEFORE_PEEK)
        RACK_BEFORE_PEEK();
#endif
        Cursor after;
        return next(out,after);
    }
    bool pop(Request& out) noexcept {
        Cursor after;
        if(!next(out,after))return false;
        rd.store(after,std::memory_order_release);
        return true;
    }
};
// The direct renderer can continue playing while the graph is stalled.
// Store only the first packet of an identical run under pressure. Publish
// every logical millisecond, including repeats, so edits, MIDI and offline
// transitions keep the same boundary. No published record is modified.
template<unsigned capacity> class PlaybackHistory {
    static_assert(capacity>=2);
    History<capacity> packets;
    alignas(64) std::atomic<unsigned> read{0};
    // A reader may have already released the physical packet when another
    // repeat arrives. Keep a private copy, never a pointer into that slot.
    Request previous{};
    alignas(64) std::atomic<unsigned> written{0};
    static constexpr unsigned half=0x7fffffffu;
    bool repeated(unsigned n)const noexcept {return !packets.beginsAt(n);}
    void repeatHeader(RequestHeader& out)const noexcept {
        out=previous;++out.tick;++out.ticket;
    }
    static void copyMessages(const Messages& source,Messages& target)noexcept {
        target.count=source.count;target.last=source.last;
        std::copy_n(source.events.begin(),source.count,target.events.begin());
    }
public:
    unsigned published()const noexcept {return written.load(std::memory_order_acquire);}
    unsigned queued()const noexcept {return published()-read.load(std::memory_order_relaxed);}
    unsigned before(unsigned boundary)const noexcept {
        const auto delta=boundary-read.load(std::memory_order_relaxed);
        return delta<=half?delta:0;
    }
    void startAt(unsigned base)noexcept {
        packets.startAt(base);
        read.store(base,std::memory_order_relaxed);
        written.store(base,std::memory_order_relaxed);
    }
    bool push(const Request& q,direct::Playback* playback)noexcept {
        const auto at=written.load(std::memory_order_relaxed);
        const auto depth=at-read.load(std::memory_order_acquire);
        if(depth>=half){
            if(playback)playback->cancelAdmission();
            return false;
        }
        // Below the ordinary queue limit keep the single-packet path.
        if(depth>=capacity/2&&q.covered&&!q.offline&&packets.continues(q,at)){
            if(playback)playback->admit();
        }else if(!packets.push(q,playback,at))return false;
        written.store(at+1,std::memory_order_release);
        return true;
    }
    bool peekHeader(RequestHeader& out)const noexcept {
        const auto at=read.load(std::memory_order_relaxed);
        if(at==published())return false;
        if(!repeated(at))return packets.peekHeader(out);
        repeatHeader(out);return true;
    }
    bool peek(Request& out)const noexcept {
        const auto at=read.load(std::memory_order_relaxed);
        if(at==published())return false;
        if(!repeated(at))return packets.peek(out);
        repeatHeader(out);copyMessages(previous.midi,out.midi);return true;
    }
    bool pop(Request& out)noexcept {
        const auto at=read.load(std::memory_order_relaxed);
        if(at==published())return false;
        if(repeated(at)){
            repeatHeader(out);copyMessages(previous.midi,out.midi);
        }else{
            if(!packets.pop(out))return false;
            if(out.covered&&!out.offline)copyMessages(out.midi,previous.midi);
        }
        static_cast<RequestHeader&>(previous)=out;
        read.store(at+1,std::memory_order_release);
        return true;
    }
};
#endif
// A reset can arrive with a complete buffer still waiting for the
// renderer. Start a fresh queue without touching any request the worker
// can still be reading. Only the host writes or resets. The worker
// retains a single page for the entire dispatch, including peek/pop.
class Requests {
public:
    // Headroom for the processing lead and a short interruption. The
    // host does not wait for this queue to fill before playback.
    static constexpr unsigned capacity=512;
    static constexpr unsigned protectedLimit=2*capacity;
    static constexpr unsigned reserve=36;
private:
#if defined(RACK_INLINE_STARTER)
    // The fixed packet budget still accepts a maximum-sized MIDI
    // message set on every tick. A sparse tick uses only the events it received.
    using Page=PlaybackHistory<protectedLimit>;
    unsigned unprotected=0;
#else
    using Page=Pipe<Request,capacity>;
#endif
    Page pages[3];
    std::atomic<unsigned> current{0},claimed{0};
    unsigned writer=0,reader=0;
public:
    void reset(){
        unsigned next=(writer+1)%3;
        if(next==claimed.load())next=(next+1)%3;
        pages[next].startAt(pages[writer].published());
        writer=next;
#if defined(RACK_INLINE_STARTER)
        unprotected=0;
#endif
        current.store(next);
    }
#if defined(RACK_INLINE_STARTER)
    direct::Playback* playback=nullptr;
#endif
    bool push(const Request& q){
#if defined(RACK_INLINE_STARTER)
        // Leave room for the first ordinary requests after rewiring a
        // directly rendered patch. A conventional graph still stops
        // after its original number of outstanding requests.
        if(!q.covered&&unprotected>=capacity&&pages[writer].queued()>=capacity){
            if(playback)playback->cancelAdmission();
            return false;
        }
        if(!pages[writer].push(q,playback))return false;
        unprotected=q.covered?0u:std::min(unprotected+1,capacity);
        return true;
#else
        return pages[writer].push(q);
#endif
    }
    unsigned published()const{return pages[current.load()].published();}
    void acquire(){
        for(;;){
            const auto index=current.load();
            if(index==reader)return;
            claimed.store(index);
            reader=index;
            if(index==current.load())return;
        }
    }
    bool valid()const{return reader==current.load();}
    unsigned before(unsigned boundary)const{return pages[reader].before(boundary);}
    unsigned queued()const{return pages[reader].queued();}
    bool peek(Request& q)const{return pages[reader].peek(q);}
    bool peekHeader(RequestHeader& q)const{return pages[reader].peekHeader(q);}
    bool pop(Request& q){return pages[reader].pop(q);}
};
// Posts are coalesced. A post between the last queue check and wait()
// remains pending. Only the worker can wait on this semaphore.
class Wake {
    std::atomic<bool> posted{false};
    #if defined(__APPLE__)
    dispatch_semaphore_t sem=dispatch_semaphore_create(0);
    #else
    sem_t sem{};
    #endif
public:
    Wake(){
        #if !defined(__APPLE__)
        if(sem_init(&sem,0,0)!=0)throw std::runtime_error("Cannot start audio worker");
        #endif
    }
    ~Wake(){
        #if defined(__APPLE__)
        #if !OS_OBJECT_USE_OBJC
        dispatch_release(sem);
        #endif
        #else
        sem_destroy(&sem);
        #endif
    }
    void signal() noexcept {
        if(posted.exchange(true,std::memory_order_acq_rel))return;
        #if defined(__APPLE__)
        dispatch_semaphore_signal(sem);
        #else
        sem_post(&sem);
        #endif
    }
    void wait(){
        #if defined(__APPLE__)
        dispatch_semaphore_wait(sem,DISPATCH_TIME_FOREVER);
        #else
        while(sem_wait(&sem)!=0)if(errno!=EINTR)throw std::runtime_error("Audio worker wait failed");
        #endif
        posted.exchange(false,std::memory_order_acq_rel);
    }
};
// Work through a transient backlog so the next audible interval has
// the correct envelope, pitch, feedback and transport history. Drop
// expired work only under sustained pressure or near queue exhaustion.
struct Recovery {
    long long start=-1,behind=0,peak=0,lastPeak=0,replayStart=-1;
    long long observedTick=-1;
    unsigned quietTicks=0;
    bool draining=false,stalled=false,graceUsed=false;
    bool backlogFell=false,previousFall=false;
    long long middle=-1,third=-1,priorGrowth=0;
    unsigned midQueue=0,thirdQueue=0;
    // Host callbacks can be longer than one quarter of a window.
    // Compare successive local maxima after actual bursts, separately
    // from the quarter samples, in both the deadline and the input queue.
    long long previous=0,crest=0,firstCrest=0;
    unsigned previousQueue=0,crestQueue=0,firstQueue=0,rises=0;
    void observe(long long distance,unsigned queued,bool reset){
        if(reset)rises=0;
        else if(distance>previous||queued>previousQueue){
            if(distance<=previous||queued<=previousQueue)rises=0;
            else{
                if(!rises||distance>=crest||queued>=crestQueue){
                    rises=0;firstCrest=distance;firstQueue=queued;
                }
                ++rises;crest=distance;crestQueue=queued;
            }
        }
        previous=distance;previousQueue=queued;
    }
    void reachedEdge(){
        // A second interruption can follow the last expired interval.
        // Allow one fresh window. Repeatedly reaching this edge without
        // ever rendering a current interval is sustained overload.
        if(!graceUsed){start=-1;stalled=false;graceUsed=true;backlogFell=previousFall=false;}
    }
    void progress(long long tick,long long expired){
        // A new burst can replace the entire backlog just when a
        // window ends. Check that the worker processed at least 56 ms
        // of expired audio without any more intervals expiring.
        // Keep the observation if another burst arrives in the last
        // few intervals. It cannot undo the progress already made.
        if(tick-start>=64-Ensemble::span&&tick-start<64&&expired==start+behind-1)
            backlogFell=true;
    }
    bool skip(long long tick,long long expired,unsigned queued,bool offline,bool independent=false){
        if(offline||tick>expired){*this=Recovery{};return false;}
        // Leave room for a 34 ms host block plus the interval in flight.
        constexpr auto pressure=Requests::capacity-Requests::reserve;
        if(queued>=pressure)draining=true;
        if(replayStart<0)replayStart=tick;
        const long long distance=expired-tick+1;
        if(start<0){
            start=tick;behind=distance;peak=distance;lastPeak=0;
            middle=third=-1;priorGrowth=0;
        }
        const auto elapsed=tick-start;
        // Debit the replay budget only for work competing with new input.
        // A batch with neither a new deadline nor a new queued request
        // demonstrably reduced both backlogs. Count its duration once.
        const auto dt=tick-observedTick;
        if(independent&&observedTick>=0&&dt>0&&dt<=Ensemble::span&&
           previous-distance==dt&&previousQueue>=queued&&previousQueue-queued==dt)
            quietTicks=std::min(pressure-64,quietTicks+unsigned(dt));
        observedTick=tick;
        observe(distance,queued,elapsed==0);
        if(elapsed>=32&&elapsed<32+Ensemble::span&&middle<0){middle=distance;midQueue=queued;}
        if(elapsed>=48&&elapsed<48+Ensemble::span&&third<0){third=distance;thirdQueue=queued;}
        peak=std::max(peak,distance);
        progress(tick,expired);
        if(tick-start>=64){
            // Three 1,024-frame callbacks at 48 kHz add exactly 64 ms.
            // One level window does not predict queue exhaustion. When
            // less than a window remains, act early only if repeating
            // the observed growth would reach the safety reserve.
            const auto growth=distance-behind;
            // Share one retry between falling peaks and two windows
            // with the same backlog at both ends but a large decline
            // inside each window. Flat continuous overload cannot qualify.
            const bool burst=previousFall&&backlogFell&&growth==0;
            previousFall=backlogFell&&growth==0;backlogFell=false;
            const bool falling=lastPeak-peak>growth&&peak-distance>growth;
            // A burst early in the window can mask a recovery in its second half.
            // Check both the expired intervals and the actual queue, twice.
            // Reserve room for the larger growth seen in the last two windows.
            constexpr unsigned gain=Ensemble::span/2;
            // After a growing window, six 1024-frame calls at 96 kHz
            // exactly offset 64 ms of work. Keep the shrinking tail.
            // Two level windows alone are not sufficient.
            const bool sustainedFall=middle-third>=gain&&third-distance>=gain&&
                midQueue>=thirdQueue+gain&&thirdQueue>=queued+gain;
            // A small backlog can still be paid within one recovery window.
            // Require a full span of net progress in the last quarter,
            // exceeding both recent increases. Use the same single retry.
            const auto increase=std::max(priorGrowth,growth);
            const bool shortTail=distance<=64&&increase<Ensemble::span&&
                third-distance>=Ensemble::span&&thirdQueue>=queued+Ensemble::span;
            // A level window can contain a series of shrinking bursts.
            // Require three declining peaks, a net drop of half a span,
            // and a final full span of progress. Use the same single
            // retry as a shrinking tail, never more queue space.
            const bool decliningArrivals=growth==0&&priorGrowth>0&&distance<=64&&
                rises>=3&&firstCrest-crest>=gain&&firstQueue>=crestQueue+gain&&
                crest-distance>=Ensemble::span&&crestQueue>=queued+Ensemble::span;
            rises=0;
            const bool recovering=(growth>0||(growth==0&&priorGrowth>0))&&
                (sustainedFall||shortTail||decliningArrivals)&&
                queued+std::max(priorGrowth,growth)<pressure-64;
            middle=third=-1;
            const bool retry=stalled&&growth>=0&&!graceUsed&&queued<pressure-64&&
                (burst||falling||recovering);
            if(retry)graceUsed=true;
            // Never carry progress across rising pressure. Even under a
            // bursty load, extra work cannot exceed spare queue capacity
            // after reserving a full observation window and host headroom.
            constexpr unsigned budget=12*64;
            if(growth>0)quietTicks=0;
            const unsigned spare=queued<pressure-64?pressure-64-queued:0;
            const unsigned credit=growth<=0&&priorGrowth<=0?std::min(spare,quietTicks):0;
            const bool keep=independent&&tick-replayStart<budget+credit&&
                std::min(priorGrowth,growth)<=Ensemble::span&&queued+increase<pressure-64;
            priorGrowth=growth;
            if((stalled&&growth>=0&&!retry&&!keep)||
               (queued>=pressure-64&&growth>0&&queued+growth>=pressure))draining=true;
            stalled=distance>=behind;
            start=tick;behind=distance;lastPeak=peak;peak=distance;
        }
        return draining;
    }
};
class Stream {
#if defined(RACK_INLINE_STARTER)
    std::unique_ptr<direct::Playback> onHost;
    bool readOnHost=false;
    // Used only by the serialized edit producer. The editor's key
    // contains all saved fields except the view and the output level.
    bool keyedProfile=false;
    double keyedVolume=0.;
#endif
    Wake wake;
    Ensemble vm;
    Requests input;
    Pipe<Result,512> output;
    std::mutex mutex;
    using Clock=std::chrono::steady_clock;
    struct Edit {
        std::string raw;
        bool recall;
        unsigned generation;
        unsigned boundary;
        unsigned long long ticket;
        Clock::time_point deadline;
        bool sameSettings;
        unsigned order;
        bool restoreNetwork=false;
    };
    // Label events at arrival. Resolve receiver changes only after a
    // successful edit on the worker, never by parsing patch text here.
    std::atomic<unsigned> editOrder{0};
    unsigned receiverOrder=0;
    std::atomic<unsigned long long> requestedRecall{0};
    unsigned long long finishedRecall=0;
    std::deque<Edit> updates;
    std::string lastEditKey;
    bool editsFull=false;
    std::string current,display,error,meter;
    unsigned meterGeneration=0; // Protected by mutex with the packet.
    std::atomic<bool> exiting{false},fatal{false},change{false},needFrame{false};
    std::atomic<unsigned> desired{1};
    std::atomic<long long> expired{-1};
    // A host may begin exporting without resetting or draining live work.
    // Retain DSP history for the queued live prefix while the host waits.
    // Once a live input was rejected, advancing an incomplete prefix
    // would age its attack before the first playable interval. Preserve
    // only the contiguous suffix. Earlier requests retain MIDI recovery.
    std::atomic<long long> exportFrom{-1};
    long long afterGap=0;
    bool wasOffline=false;
    std::atomic<bool> preparing{false};
    unsigned active=1,prepared=1;
    void activate(unsigned generation){
        vm.reset();active=generation;selective=false;headroom=0;
        if(preparing.load()){
            std::lock_guard<std::mutex> lock(mutex);
            prepared=generation;
            ready.notify_all();
        }
    }
    bool selective=false;
    unsigned headroom=0;
    std::atomic<unsigned> overruns{0},revision{0};
    // A background graph result can be late while a covered native
    // sample is available. Retain the original strict overrun diagnostic,
    // and separately count output frames that lacked a required sample.
    std::atomic<std::uint64_t> unavailableFrames{0};
    static_assert(std::atomic<std::uint64_t>::is_always_lock_free);

    std::thread worker;
    std::condition_variable ready;
    bool started=false;
    Request req{};
    long long hostPos=0,inputTick=0,lastRead=-1,received=-1,submitted=-1;
    int delay=0;
    unsigned margin=10;
    double rate=48000;
    unsigned epoch=1;
    unsigned long long issued=0,pending=0;
    std::atomic<unsigned long long> delivered{0};
    Result next{},window[3]{};
    std::array<Event,Machine::maxMessages> fresh{};
    unsigned incoming=0;
    bool panic=false;
    unsigned panicOrder=0;
    void startup(){
        #if defined(__APPLE__)
        pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE,0);
        #endif
        try {
            auto init=vm.open();
            // Exercise cold code paths away from the DAW callback.
            vm.call(vm.primeFn);
            vm.io[97]=1;
            for(int k=0;k<120;k++)vm.render();
            vm.io[97]=0;vm.reset();
            JSGarbageCollect(vm.ctx);
            {std::lock_guard<std::mutex> lock(mutex);current=display=init;started=true;}
            ready.notify_all(); work();
        }catch(const std::exception& e){
            {std::lock_guard<std::mutex> lock(mutex);error=e.what();started=true;fatal=true;}
            ready.notify_all();
        }
    }
    unsigned accept(Deferred& deferred){
        #if defined(RACK_TIME_SCOPE)
        RACK_TIME_SCOPE(edit);
        #endif
        std::deque<Edit> batch;
        unsigned available=0;
        {
            std::lock_guard<std::mutex> lock(mutex);
            if(!input.valid())return 0;
            while(!updates.empty()){
                available=input.before(updates.front().boundary);
                if(available)break;
                batch.push_back(std::move(updates.front()));
                updates.pop_front();
            }
            // A stopped host may still have a pending playback update
            // after the editor has already displayed its page.
            if(updates.empty())change=false;
        }
        for(auto& item:batch){
            bool checking=false;
            try {
                // Honor the host reset that preceded this edit. A Strike
                // queued after prepare must survive, one before it must not.
                if(item.recall||active!=item.generation){
                    activate(item.generation);
                }
                // A rejected editor message must not silence held notes.
                // Check the owning context before touching parallel lanes.
                if(!item.recall&&vm.checkEditFn){
                    checking=true;
                    vm.call(vm.checkEditFn,JSValueMakeString(vm.ctx,JSName(item.raw)));
                    checking=false;
                }
                auto j=vm.patch(item.raw);
                JSValueRef exc=nullptr;
                const auto moved=JSObjectGetProperty(vm.ctx,vm.patchFn,JSName("midiChanged"),&exc);
                vm.check(exc);
                if(JSValueToBoolean(vm.ctx,moved)){
                    receiverOrder=item.order;
                    deferred.retire(receiverOrder);
                }
                std::string panelError;
                if(item.recall&&item.raw.find("\"actions\"")==std::string::npos){
                    // Reusing a key can keep the previous envelope and mode
                    // smoothing. Seed the restored graph from its own curve.
                    // Continuous panel edits must retain their history.
                    if(item.restoreNetwork)vm.reset();
                    const bool loading=item.deadline!=Clock::time_point{};
                    // Leave time to clear the temporary histories before
                    // the host can send its first buffer. Never wait here.
                    panelError=vm.prepareVoices([&]{
                        return !input.queued()&&!change&&!exiting&&active==desired.load()&&
                            (!loading||Clock::now()+std::chrono::seconds(1)<item.deadline);
                    },loading);
                }
                std::lock_guard<std::mutex> lock(mutex);
                current=j;
                if(updates.empty() && &item==&batch.back())display=j;
                // A project can reuse the same node keys and transport
                // generation. Retire only the unread frame on commit.
                if(item.recall){meter.clear();++revision;}
                error=std::move(panelError);
            } catch(const std::exception& e){
                if(!checking){vm.reset();vm.patch(current);}
                std::lock_guard<std::mutex> lock(mutex);
                error=e.what();
                // A newer edit owns the saved preview while it is pending.
                if(updates.empty() && &item==&batch.back())display=current;
                ++revision;
            }
            if(item.ticket){
                std::lock_guard<std::mutex> lock(mutex);
                finishedRecall=item.ticket;
                ready.notify_all();
            }
        }
        return available;
    }
    void work(){
        Deferred deferred{};Recovery recovery;Ensemble::Batch data{};
        unsigned frameAge=0;
        while(!exiting){
#if defined(RACK_WORKER_TEST)
            RACK_WORKER_TEST(exiting);
#endif
            // Acquire the request before checking edits. A Strike posted
            // before the request must reach this interval. Keep the head
            // visible to the warm-up guard while applying the patch.
            input.acquire();
            const bool live=input.queued()!=0;
            const unsigned beforeEdit=change.load()?accept(deferred):0;
#if defined(RACK_AFTER_EDITS)
            RACK_AFTER_EDITS(exiting);
#endif
            Request q;
            if(!input.valid())continue;
            if(live)input.pop(q);
            else if(input.queued())continue;
#if defined(RACK_IDLE_CHECK)
            if(!live)RACK_IDLE_CHECK(desired,active,exiting);
#endif
            if(!live){
                const auto generation=desired.load();
                // A helper may have submitted a project between the edit
                // check and a message-thread prepare. Complete that edit
                // before acknowledging this generation to the host.
                if(active!=generation){
                    if(change.load())continue;
                    activate(generation);
                }
                // A reset or a stalled worker can let the first host buffers
                // arrive after the idle check. Keep the pending frame and
                // reconsider the audio queue before starting to draw it.
                if(!input.valid()||input.queued())continue;
            }
            constexpr unsigned framePeriod=84;
            unsigned frameLimit=framePeriod;
            if(live){
                if(q.generation!=desired.load())continue;
                // The recall boundary can land inside a partially filled MIDI
                // step, or after expired notes were folded forward. Keep old
                // messages on the old graph even without a transport reset.
                if(deferred.generation!=q.generation||deferred.recall!=finishedRecall){
                    deferred={};deferred.generation=q.generation;
                    deferred.recall=finishedRecall;recovery={};
                }
                if(q.recall!=finishedRecall)q.midi.count=0;
                else q.midi.retire(receiverOrder);
                // Under load keep the full signal path to Listen. If the host has
                // already missed a deadline, discard only expired requests.
                // Never skip the remaining, still playable part of the queue.
                // Fold note events forward in order, including pedal and note-off.
                auto depth=input.queued();
                const auto frontier=expired.load();
                // A burst can still fit entirely inside the live processing lead.
                // Keep the clock of an unmonitored voice running until the host
                // has actually missed audio. A later Listen edit may need it.
                // The live prefix includes unexpired requests still in
                // the latency line. Keep every eligible voice advancing.
                const auto resume=q.offline?-1:exportFrom.load(std::memory_order_acquire);
                const bool finishingLive=resume>=0&&q.tick>=resume;
                if(!q.offline&&!q.covered&&!finishingLive&&q.tick<=frontier&&depth>q.margin)selective=true;
                // A transient underrun must not permanently suspend voices on
                // a later Listen edit. Require sustained headroom before
                // restoring normal playback. Count one full meter cycle
                // of live requests, never faster-than-live exports.
                if(selective){
                    if(q.offline||q.tick<=frontier||depth>q.margin)headroom=0;
                    else if(++headroom>=48){selective=false;headroom=0;}
                }
                // Late output can be discarded. The corresponding DSP
                // state must remain current for the next edit or bounce.
                // A directly played tick that reached this queue is part of
                // the performance, even in the last 36 slots. Skipping it
                // moves every later edit or export back by one millisecond.
                // Keep the normal pressure limits for worker-only requests.
                if(recovery.skip(q.tick,frontier,depth,q.offline||q.covered||finishingLive,vm.concurrent())){
                    selective=true;headroom=0;
                    deferred.fold(q.midi);
                    // The final accepted request can itself have expired.
                    delivered.store(q.ticket,std::memory_order_release);
                    continue;
                }
                unsigned count=1;
                auto pack=[&](const Request& msg,Ensemble::Block& io){
                    io[291]=msg.offline?0.f:(selective&&!msg.covered&&!finishingLive?1.f:2.f);
                    if(deferred.count)deferred.fold(msg.midi);
                    const Messages& packet=deferred.count?static_cast<const Messages&>(deferred):msg.midi;
                    const auto total=packet.count;
                    io[96]=msg.tempo;io[97]=msg.running?1.f:0.f;
                    unsigned k=99;
                    const bool packed=total>Machine::maxMessages;
                    if(packed){
                        // Keep the normal 16-channel emergency release visible
                        // to older engines. The high bits of the first status
                        // carry the number of ordered events that follow.
                        static_assert(16*3+Messages::capacity<=Machine::maxMessages*3);
                        io[98]=16;
                        for(unsigned ch=0;ch<16;++ch){
                            io[k++]=float(176+ch);io[k++]=120;io[k++]=0;
                        }
                        io[99]=float((total<<8)|176);
                    }else io[98]=float(total);
                    for(unsigned i=0;i<total;++i){
                        const auto& e=packet.events[i];
                        // A three-byte MIDI word fits exactly in a float.
                        if(packed)io[k++]=float((e.status<<16)|(e.a<<8)|e.b);
                        else{io[k++]=e.status;io[k++]=e.a;io[k++]=e.b;}
                    }
                    deferred.count=0;
                };
                // Publish each interval when its final sample is ready.
                // The sole writer may be a pool lane. Dispatch joins both
                // lanes before this stack-bound receiver can go out of scope.
                unsigned sent=0;
                auto publish=[&](const Ensemble::Block& data) noexcept {
                    // Every processor and meter has advanced. Avoid packing
                    // the result if it was already too late at batch entry.
                    // Retain the second check for deadlines crossed in flight.
                    const auto tick=q.tick+sent++;
                    if(!q.offline&&tick<=frontier)return;
                    Result b;b.generation=q.generation;b.tick=tick;
                    for(int k=0;k<96;k++){
                        const float v=data[k];b.samples[k]=std::isfinite(v)?std::clamp(v,-1.0f,1.0f):0.f;
                    }
                    if((q.offline||b.tick>expired.load())&&!output.push(b))++overruns;
                };
                try{
                    #if defined(RACK_TIME_SCOPE)
                    RACK_TIME_SCOPE(audioSpan);
                    #endif
                    if(active!=q.generation)activate(q.generation);
                    if(vm.concurrent()&&!q.offline){
                        // Consume only contiguous host requests already available.
                        // Never wait for a span to fill or predict future input.
                        pack(q,data[0]);
                        Request more;
                        // Acquire the header before checking edits. Fetch the MIDI
                        // range only once, after the tick qualifies for this span.
                        while(count<Ensemble::span&&input.peekHeader(more)&&(count<beforeEdit||!change.load())&&
                              !more.offline&&more.generation==q.generation&&more.tick==q.tick+count&&
                              (q.tick>frontier||more.tick<=frontier)){
                            input.pop(more);
                            if(more.recall!=finishedRecall)more.midi.count=0;
                            else more.midi.retire(receiverOrder);
                            pack(more,data[count++]);
                        }
                        Ensemble::Receiver sink{&publish,[](void* p,const Ensemble::Block& b) noexcept {
                            (*static_cast<decltype(publish)*>(p))(b);
                        }};
                        vm.renderBatch(data,count,&sink);
                    }else{
                        pack(q,vm.io);vm.render();publish(vm.io);
                    }
                    // A moving deadline belongs to the same interruption.
                    if(q.tick+count-1==frontier&&expired.load()==frontier)recovery.reachedEdge();
                    // A new callback may arrive between finishing the span and
                    // reading the next request. Record completed work before
                    // that gap, but only if the same deadline still holds.
                    else if(!q.offline&&q.tick+count-1<frontier)
                        recovery.progress(q.tick+count,expired.load());
                }catch(const std::exception& e){
                    std::lock_guard<std::mutex> lock(mutex);error=e.what();
                }
                // If a later interval failed, do not replay an earlier one.
                while(sent<count)publish(Ensemble::Block{});
                // A batch contains consecutive host ticks and thus consecutive tickets.
                delivered.store(q.ticket+count-1,std::memory_order_release);
                frameAge+=count;
                // The host may have missed a deadline during this render.
                // Keep the original depth as well: a batch can consume
                // several queued requests before the display check.
                if(!q.offline&&frameAge>=framePeriod&&(depth>q.margin||input.queued()>q.margin)){
                    const auto latest=expired.load();
                    if(latest>=0&&q.tick<=latest+Ensemble::span)frameLimit+=Ensemble::span;
                }
            }
            // Defer graphics during a burst. Keep the pending request for the
            // next drain, with a bound on the time between snapshots.
            if(!needFrame.load())frameAge=std::min(frameAge,framePeriod);
            else if((!live||input.queued()<3||frameAge>=frameLimit)&&needFrame.exchange(false)){
                #if defined(RACK_TIME_SCOPE)
                RACK_TIME_SCOPE(display);
                #endif
                frameAge=0;
                try {
                    auto m=vm.frame();
                    std::lock_guard<std::mutex> lock(mutex);
                    // A host reset can overlap frame generation.
                    meter=std::move(m);meterGeneration=active;
                }catch(const std::exception& e){std::lock_guard<std::mutex> lock(mutex);error=e.what();}
            }
            if(!live){
                #if defined(RACK_TIME_SCOPE)
                RACK_TIME_SCOPE(waitForInput);
                #endif
                wake.wait();
            }
        }
    }
    void readUntil(long long first,long long t,bool bounce){
        if(t<=received)return;
        // A missed deadline belongs to a sample, not to every remaining
        // sample of the same interval. Retry until the last needed tap
        // has passed. Only a bounce may wait.
        // Lookahead can miss the next interval while the preceding
        // interval still supplies one cubic tap. Retire the old interval
        // when that tap is gone, even if no new miss was counted.
        if(!bounce&&first<=lastRead&&received<first-1)expired.store(first-1);
        received=std::max(received,first-1);
        while(received<t&&!fatal){
            if(next.tick>received&&next.generation==epoch){
                if(next.tick>t){received=t;break;}
                received=next.tick;window[received%3]=next;next.tick=-1;
                continue;
            }
            // Only a future result needs to be staged. Copy playable
            // samples straight to the window before releasing the slot.
            if(!output.consume([&](const Result& item) noexcept {
                if(item.generation!=epoch||item.tick<=received)return;
                if(item.tick>t){next=item;received=t;return;}
                received=item.tick;
                window[received%3]=item;
            })){
                // An overflowing live callback can leave a hole just
                // before a bounce. No worker can deliver a request
                // the host never queued.
                if(!bounce||exiting||received>=submitted)break;
#if defined(RACK_WAITING_EXPORT)
                RACK_WAITING_EXPORT();
#endif
                std::this_thread::sleep_for(std::chrono::microseconds(90));
            }
        }
        // Count each missing interval once, even if its tail arrives.
        // A fractional position can request two taps beyond the current
        // block and still need the last sample of the preceding block.
        while(lastRead<t){
            const auto want=++lastRead;
            if(window[want%3].tick!=want){
                if(!bounce)expired.store(first-1);
                ++overruns;
            }
        }
    }
    const float* stereoBlock(long long tick,bool& missing)const noexcept {
        static constexpr float silence[96]{};
#if defined(RACK_INLINE_STARTER)
        if(onHost&&(readOnHost?onHost->owns(tick):onHost->live(tick)))
            return onHost->pairAt(48*tick);
#endif
        const auto& b=window[tick%3];
        if(b.tick==tick)return b.samples;
        missing=true;return silence;
    }
    const float* pairAt(long long n,bool& missing)const noexcept {
        static constexpr float silence[2]{};
        if(n<0)return silence;
        return stereoBlock(n/48,missing)+2*(n%48);
    }
public:
    explicit Stream(std::string path,Ensemble::Scheduling policy=Ensemble::Scheduling::automatic)
        :vm(std::move(path),policy) {
#if defined(RACK_INLINE_STARTER)
        try{onHost=std::make_unique<direct::Playback>();}catch(const std::exception&){onHost.reset();}
        input.playback=onHost.get();
#endif
        worker=std::thread([this]{startup();});
        std::unique_lock<std::mutex> lock(mutex);
        ready.wait(lock,[this]{return started;});
    }
    ~Stream(){exiting=true;wake.signal();if(worker.joinable())worker.join();}
    unsigned version()const{return revision.load();}
    std::string patch(){
        std::lock_guard<std::mutex> lock(mutex);return display;
    }
    void apply(const std::string& raw,const std::string& persistent,bool recall,std::string key={},bool loading=false
#if defined(RACK_INLINE_STARTER)
               ,const direct::Profile* plan=nullptr
#endif
    ){
        std::unique_lock<std::mutex> lock(mutex);
        const auto generation=desired.load();
        // Publish the edit gate before reading the producer cursor. A
        // worker acquiring a later request will also see this gate.
        change=true;
        if(recall){
            while(!updates.empty()&&updates.front().generation!=generation)updates.pop_front();
            key.clear();editsFull=false;
        }else if(!updates.empty()&&updates.back().generation!=generation){
            // The reset retired these audio intervals. Retain the last
            // settings in a run of equivalent edits for validation and
            // rollback. Never cross a recall or a different patch.
            auto last=updates.end()-1,first=last;
            while(first!=updates.begin()&&first->sameSettings)--first;
            last->sameSettings=false;
            if(first!=last)updates.erase(first,last);
        }
        // Never merge page or level changes across submitted sound.
        const bool sameGeneration=!updates.empty()&&updates.back().generation==generation;
        const bool repeats=!key.empty()&&key==lastEditKey;
        const bool samePage=sameGeneration&&repeats;
        // The saved state excludes actions. Different Strike targets
        // still share a patch. Retire those gestures only after reset.
        const bool sameSettings=!updates.empty()&&!recall&&!updates.back().recall&&
            (samePage||display==persistent);
        // Reserve the first gesture after reset even when all 129 edits
        // differ. Keep the previous gesture for any preceding audio.
        // Identical retries across resets collapse only once retired.
        const auto limit=sameGeneration?129u:(sameSettings?131u:130u);
        const bool full=updates.size()>=limit;
        // A command includes its entire saved patch. At capacity it may
        // take the slot of a command-free edit of that exact patch only.
        // With no incoming key, sameSettings requires byte equality and
        // excludes recalls. Storing the empty key protects every action
        // in this message from being replaced by a subsequent Strike.
        const bool carriesPage=full&&key.empty()&&!lastEditKey.empty()&&sameSettings;
        const auto previousRecall=requestedRecall.load(std::memory_order_relaxed);
        const auto ticket=recall?previousRecall+1:0;
        bool restoreNetwork=false;
#if defined(RACK_INLINE_STARTER)
        restoreNetwork=recall&&plan&&plan->network.enabled();
        // A view-only change does not consume a direct edit slot.
        const bool keyed=plan&&!recall&&!key.empty();
        const bool viewOnly=keyed&&keyedProfile&&repeats&&plan->volume==keyedVolume;
#endif
        unsigned boundary,order;
        bool merge;
        for(;;){
#if defined(RACK_INLINE_STARTER)
            boundary=onHost?onHost->boundary():input.published();
#else
            boundary=input.published();
#endif
            const bool sameTick=sameGeneration&&updates.back().boundary==boundary;
            merge=sameTick&&(samePage||carriesPage);
            if(full&&!merge&&!(recall&&sameTick)){
                editsFull=true;++revision;return;
            }
            order=merge?updates.back().order:editOrder.load(std::memory_order_relaxed)+1;
#if defined(RACK_INLINE_STARTER)
            // The host may have accepted audio while the editor prepared
            // the profile. In that case keep the preceding edits intact,
            // and check merge and capacity again at the new boundary.
            if(onHost&&!viewOnly&&!onHost->post(plan,boundary,ticket,order,true,previousRecall))continue;
#if defined(RACK_AFTER_POST)
            if(onHost&&!viewOnly)RACK_AFTER_POST();
#endif
#endif
            break;
        }
        if(recall)while(!updates.empty()&&updates.back().boundary==boundary)updates.pop_back();
        if(!merge)editOrder.store(order,std::memory_order_release);
#if defined(RACK_INLINE_STARTER)
        keyedProfile=keyed;
        if(keyed)keyedVolume=plan->volume;
#endif
        if(ticket)requestedRecall.store(ticket,std::memory_order_release);
#if defined(RACK_AFTER_RECALL)
        if(ticket)RACK_AFTER_RECALL();
#endif
        const auto deadline=ticket&&loading?Clock::now()+std::chrono::seconds(5):Clock::time_point{};
        if(merge)updates.back().raw=raw;
        else updates.push_back({raw,recall,generation,boundary,ticket,deadline,sameSettings,order,restoreNetwork});
        lastEditKey=std::move(key);display=persistent;wake.signal();
        // The host can submit its first live block as soon as a project
        // restore returns. Only an idle message-thread restore waits.
        // A newer recall supersedes this one, even in the same generation.
        if(ticket)ready.notify_all();
        if(ticket&&loading)
            ready.wait_until(lock,deadline,[&]{
                return finishedRecall>=ticket||requestedRecall!=ticket||fatal||exiting;
            });
    }
    std::string snapshot(){
        // Take the previous packet before asking for its replacement.
        // A fast worker may finish the next frame inside wake.signal().
        std::string f;
        {
            std::lock_guard<std::mutex> lock(mutex);
            f.swap(meter);
            if(meterGeneration!=desired.load())f.clear();
        }
        needFrame=true;wake.signal();
#if defined(RACK_FRAME_REQUESTED)
        RACK_FRAME_REQUESTED();
#endif
        return f;
    }
    unsigned misses()const{return overruns.load();}
    std::uint64_t missingFrames()const noexcept{return unavailableFrames.load(std::memory_order_relaxed);}
    std::string status(){
        std::lock_guard<std::mutex> lock(mutex);
        if(!error.empty())return error;
        if(overruns.exchange(0))return "Audio overrun. Reduce the patch or increase the host buffer.";
        if(editsFull){editsFull=false;return "Edit queue full. The last edit was not applied.";}
        return {};
    }
    int prepare(double sampleRate,int maxBlock,bool messageThread=false){
        rate=std::clamp(sampleRate,8000.,384000.);
        // Fixed for this prepare cycle. Small blocks retain a short lead.
        // Reserve headroom for bursts of adjacent host callbacks. Keep
        // the total below the request queue's capacity.
        delay=int(std::ceil(rate*.016))+4*std::clamp(maxBlock,1,int(rate*.034));
        #if defined(__x86_64__)
        // Limit additional scheduling headroom to one block on Intel.
        // A 127-frame callback adds 127 samples, never a large-block delay.
        delay+=std::clamp(maxBlock,1,int(rate*.02));
        #endif
        // A large host callback must not need its own still-pending
        // samples. Preserve the existing delay for normal block sizes.
        delay=std::max(delay,int(std::ceil(rate*.016))+std::clamp(maxBlock,1,int(rate*.20)));
        margin=std::max(10u,5u+unsigned(std::ceil(std::clamp(maxBlock,1,int(rate*.052))*1000./rate)));
        // Rebuilding a previously played graph can outlast the lead of
        // a small block. Only an explicit message-thread prepare can
        // wait for it. Transport resets and audio callbacks never wait.
        if(messageThread)preparing.store(true);
        reset();
        if(messageThread){
            const auto target=epoch;
            std::unique_lock<std::mutex> lock(mutex);
            ready.wait_for(lock,std::chrono::seconds(1),[&]{
                return prepared==target||desired.load()!=target||fatal||exiting;
            });
            preparing.store(false);
        }
        return delay;
    }
    void reset(){
#if defined(RACK_INLINE_STARTER)
        if(onHost)onHost->reset();
#endif
        unavailableFrames.store(0,std::memory_order_relaxed);
        wasOffline=false;afterGap=0;exportFrom.store(-1,std::memory_order_release);
        ++epoch;pending=0;expired.store(-1);input.reset();desired.store(epoch);inputTick=hostPos=0;lastRead=received=submitted=-1;next=Result{};
        for(auto& frame:window)frame=Result{};
        req=Request{};incoming=0;panic=false;
        Result discard;while(output.pop(discard)){}
        wake.signal();
    }
    void event(unsigned char s,unsigned char a,unsigned char b){
        if(s<128||s>=240)return;
        unsigned long long recall;
        unsigned order;
#if defined(RACK_INLINE_STARTER)
        if(onHost){
            const auto stamp=onHost->midiNotice();
            recall=stamp.recall;order=stamp.order;
        }else
#endif
        {
            recall=requestedRecall.load(std::memory_order_acquire);
            order=editOrder.load(std::memory_order_acquire);
        }
        if(req.recall!=recall){req.recall=recall;req.midi.count=incoming=0;panic=false;}
        if(incoming<fresh.size())fresh[incoming++]={s,a,b,order};
        else {panic=true;panicOrder=order;}
    }
    void finishOfflineBlock(){
        // Bounce callbacks can run far ahead of wall time. Leave completed
        // results in the latency queue so the very next callback may be
        // live, even when the host neither pauses nor resets the processor.
        // A sub-millisecond bounce might not submit a request of its own.
        // Include the live prefix, but never wait for a failed enqueue.
        while(pending&&delivered.load(std::memory_order_acquire)!=pending&&!fatal&&!exiting)
            std::this_thread::sleep_for(std::chrono::microseconds(90));
        pending=0;
    }
    void sample(float& l,float& r,float bpm,bool transport,bool offline){
        if(wasOffline!=offline){
            wasOffline=offline;
            exportFrom.store(offline?afterGap:-1,std::memory_order_release);
        }
        ++hostPos;
        if(hostPos*1000.>=double(inputTick+1)*rate){
            // Keep the current interval separate even when the preceding
            // request could not be sent. An actual 65th event in this
            // interval still triggers a release across all channels.
#if defined(RACK_INLINE_STARTER)
            const auto directCount=incoming;const bool directPanic=panic;
            const auto directBoundary=input.published();
            // A full restore can re-enable direct sound on this very tick.
            // Protect its first interval before the graph can drop it.
            req.covered=!offline&&onHost;
            if(req.covered&&!onHost->ready()){
                onHost->configure(directBoundary);
                req.covered=onHost->ready();
            }
#if defined(RACK_RESTORE_EDGE)
            RACK_RESTORE_EDGE(0);
#endif
#endif
            if(panic)req.midi.release(panicOrder);
            else req.midi.append(fresh.data(),incoming,incoming);
            incoming=0;panic=false;
            req.generation=epoch;req.tick=inputTick++;
            req.tempo=bpm;req.running=transport;req.offline=offline;req.margin=margin;
            req.ticket=++issued;
            for(;;){
                if(input.push(req)){
                    submitted=req.tick;pending=req.ticket;
                    req.midi.count=0;wake.signal();break;
                }
#if defined(RACK_INLINE_STARTER)
                // A full restore can land between the eligibility check
                // and the ordinary queue limit. Recheck once on rejection.
                // Only a newly covered tick can use the reserved history.
                if(!offline&&onHost&&!req.covered&&!fatal){
                    onHost->configure(directBoundary);
                    if(onHost->ready()){
                        req.covered=true;
                        continue;
                    }
                }
#endif
                // A full audio queue did not lose any MIDI as long as
                // the pending messages fit. Carry them forward in order.
                // Only an actual event overflow needs All Sound Off.
                if(!offline||fatal){afterGap=inputTick;++overruns;break;}
                std::this_thread::sleep_for(std::chrono::microseconds(90));
            }
#if defined(RACK_INLINE_STARTER)
#if defined(RACK_RESTORE_EDGE)
            RACK_RESTORE_EDGE(1);
#endif
            if(onHost){
                if(!offline&&!req.covered&&submitted!=req.tick)
                    onHost->skipUncovered(req.tick);
                else
                    onHost->render<true>(directBoundary,req.tick,fresh.data(),directCount,directPanic,bpm,transport,req.recall,offline,panicOrder);
            }
#endif
        }
#if defined(RACK_INLINE_STARTER)
        readOnHost=!offline&&bool(onHost);
#endif
        if(hostPos<=delay||fatal){l=r=0;return;}
        bool missing=false;
        auto countMissing=[&]() noexcept {if(missing)unavailableFrames.fetch_add(1,std::memory_order_relaxed);};
        if(rate==48000.){
            const auto n=hostPos-1-delay;
            const auto tick=n/48;
            readUntil(tick,tick,offline);
            const float* pair=stereoBlock(tick,missing)+2*(n%48);
            l=pair[0];r=pair[1];countMissing();return;
        }
        double pos=double(hostPos-1-delay)*48000./rate;
        auto n=(long long)pos;auto x=float(pos-double(n));
        if(x==0){
            // Only a faster host can request n-1 again on the next
            // fractional sample. At 48 kHz or below it is already past.
            const auto first=rate<=48000.0?n/48:(n-1)/48;
            readUntil(first,n/48,offline);
            const auto* pair=pairAt(n,missing);
            l=pair[0];r=pair[1];countMissing();return;
        }
        readUntil((n-1)/48,(n+2)/48,offline);
        // Adjacent taps may come from different renderers at a transition.
        // All four taps use the same renderer except at interval edges.
        // Keep the per-tap lookup at a boundary, including the first sample.
        const auto offset=n%48;
        const bool interior=offset>=1&&offset<=45;
        const auto* here=stereoBlock(n/48,missing)+2*offset;
        const auto* prev=interior?here-2:pairAt(n-1,missing);
        const auto* following=interior?here+2:pairAt(n+1,missing);
        const auto* last=interior?here+4:pairAt(n+2,missing);
        auto cubic=[&](int c){
            auto a=prev[c],b=here[c],d=following[c],e=last[c];
            return b+0.5f*x*((d-a)+x*((2*a-5*b+4*d-e)+x*(3*(b-d)+e-a)));
        };
        l=cubic(0);r=cubic(1);countMissing();
    }
};
}
