// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Ensemble.h"
#include <atomic>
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
    bool peek(T& out)const{
#if defined(RACK_BEFORE_PEEK)
        RACK_BEFORE_PEEK();
#endif
        auto r=rd.load(std::memory_order_relaxed);
        if(r==wr.load(std::memory_order_acquire))return false;
        out=data[r%capacity];return true;
    }
    bool pop(T& out){
        auto r=rd.load(std::memory_order_relaxed);
        if(r==wr.load(std::memory_order_acquire))return false;
        out=data[r%capacity];rd.store(r+1,std::memory_order_release);return true;
    }
};
struct Event {
    unsigned char status,a,b;
};
struct Request {
    unsigned generation=0,count=0,margin=10;
    long long tick=0;
    unsigned long long offlineTicket=0,recall=0;
    bool running=false,offline=false;
    float tempo=0;
    std::array<Event,Machine::maxMessages> events{};
};
struct Result {
    unsigned generation=0;
    long long tick=-1;
    float samples[96]{};
};
// A reset can arrive with a complete buffer still waiting for the
// renderer. Start a fresh queue without touching any request the worker
// can still be reading. Only the host writes or resets. The worker
// retains a single page for the entire dispatch, including peek/pop.
class Requests {
public:
    // Headroom for the processing lead and a short interruption. The
    // host does not wait for this queue to fill before playback.
    static constexpr unsigned capacity=512;
private:
    using Page=Pipe<Request,capacity>;
    Page pages[3];
    std::atomic<unsigned> current{0},claimed{0};
    unsigned writer=0,reader=0;
public:
    void reset(){
        unsigned next=(writer+1)%3;
        if(next==claimed.load())next=(next+1)%3;
        pages[next].startAt(pages[writer].published());
        writer=next;
        current.store(next);
    }
    bool push(const Request& q){return pages[writer].push(q);}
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
    long long start=-1,behind=0;
    bool draining=false,stalled=false,graceUsed=false;
    void reachedEdge(){
        // A second interruption can follow the last expired interval.
        // Allow one fresh window. Repeatedly reaching this edge without
        // ever rendering a current interval is sustained overload.
        if(!graceUsed){start=-1;stalled=false;graceUsed=true;}
    }
    bool skip(long long tick,long long expired,unsigned queued,bool offline){
        if(offline||tick>expired){*this=Recovery{};return false;}
        // Leave room for a 34 ms host block plus the interval in flight.
        constexpr auto pressure=Requests::capacity-36;
        if(queued>=pressure)draining=true;
        const long long distance=expired-tick+1;
        if(start<0){start=tick;behind=distance;}
        if(tick-start>=64){
            // Three 1,024-frame callbacks at 48 kHz add exactly 64 ms.
            // One level window does not predict queue exhaustion. When
            // less than a window remains, act early only if repeating
            // the observed growth would reach the safety reserve.
            const auto growth=distance-behind;
            if((stalled&&growth>=0)||
               (queued>=pressure-64&&growth>0&&queued+growth>=pressure))draining=true;
            stalled=distance>=behind;
            start=tick;behind=distance;
        }
        return draining;
    }
};
class Stream {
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
    };
    std::atomic<unsigned long long> requestedRecall{0};
    unsigned long long finishedRecall=0;
    std::deque<Edit> updates;
    std::string pendingKey;
    bool editsFull=false;
    std::string current,display,error,meter;
    std::atomic<bool> exiting{false},fatal{false},change{false},needFrame{false};
    std::atomic<unsigned> desired{1};
    std::atomic<long long> expired{-1};
    std::atomic<bool> preparing{false};
    unsigned active=1,prepared=1;
    void activate(unsigned generation){
        vm.reset();active=generation;selective=false;
        if(preparing.load()){
            std::lock_guard<std::mutex> lock(mutex);
            prepared=generation;
            ready.notify_all();
        }
    }
    bool selective=false;
    std::atomic<unsigned> overruns{0},revision{0};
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
    bool panic=false;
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
    unsigned accept(){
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
            if(updates.empty()){pendingKey.clear();change=false;}
        }
        for(auto& item:batch){
            try {
                // Honor the host reset that preceded this edit. A Strike
                // queued after prepare must survive, one before it must not.
                if(item.recall||active!=item.generation){
                    activate(item.generation);
                }
                auto j=vm.patch(item.raw);
                std::string panelError;
                if(item.recall&&item.raw.find("\"actions\"")==std::string::npos){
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
                if(item.recall)++revision;
                error=std::move(panelError);
            } catch(const std::exception& e){
                vm.reset();vm.patch(current);
                std::lock_guard<std::mutex> lock(mutex);
                error=e.what();display=current;++revision;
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
        Request deferred{};Recovery recovery;Ensemble::Batch data{};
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
            const unsigned beforeEdit=change.load()?accept():0;
#if defined(RACK_AFTER_EDITS)
            RACK_AFTER_EDITS(exiting);
#endif
            Request q;
            if(!input.valid())continue;
            if(live)input.pop(q);
            else if(input.queued())continue;
            if(!live&&active!=desired.load()){
                activate(desired.load());
            }
            if(live){
                if(q.generation!=desired.load())continue;
                // The recall boundary can land inside a partially filled MIDI
                // step, or after expired notes were folded forward. Keep old
                // messages on the old graph even without a transport reset.
                if(deferred.generation!=q.generation||deferred.recall!=finishedRecall){
                    deferred={};deferred.generation=q.generation;
                    deferred.recall=finishedRecall;recovery={};
                }
                if(q.recall!=finishedRecall)q.count=0;
                // Under load keep the full signal path to Listen. If the host has
                // already missed a deadline, discard only expired requests.
                // Never skip the remaining, still playable part of the queue.
                // Fold note events forward in order, including pedal and note-off.
                auto depth=input.queued();
                const auto frontier=expired.load();
                // A burst can still fit entirely inside the live processing lead.
                // Keep the clock of an unmonitored voice running until the host
                // has actually missed audio. A later Listen edit may need it.
                if(!q.offline&&q.tick<=frontier&&depth>q.margin)selective=true;
                if(recovery.skip(q.tick,frontier,depth,q.offline)){
                    selective=true;
                    for(unsigned i=0;i<q.count;++i){
                        if(deferred.count==deferred.events.size()){
                            deferred.count=0;
                            for(int c=0;c<16;++c)deferred.events[deferred.count++]={(unsigned char)(176+c),120,0};
                        }
                        deferred.events[deferred.count++]=q.events[i];
                    }
                    continue;
                }
                if(deferred.count){
                    if(deferred.count+q.count<=q.events.size()){
                        std::move_backward(q.events.begin(),q.events.begin()+q.count,q.events.begin()+q.count+deferred.count);
                        std::copy_n(deferred.events.begin(),deferred.count,q.events.begin());
                        q.count+=deferred.count;
                    }else{
                        q.count=0;
                        for(int c=0;c<16;++c)q.events[q.count++]={(unsigned char)(176+c),120,0};
                    }
                    deferred.count=0;
                }
                unsigned count=1;
                auto pack=[&](const Request& msg,Ensemble::Block& io){
                    io[291]=msg.offline?0.f:(selective?1.f:2.f);
                    io[96]=msg.tempo;io[97]=msg.running?1.f:0.f;io[98]=float(msg.count);
                    for(unsigned k=0;k<msg.count;k++){
                        io[99+3*k]=msg.events[k].status;
                        io[100+3*k]=msg.events[k].a;io[101+3*k]=msg.events[k].b;
                    }
                };
                // Publish each interval when its final sample is ready.
                // The sole writer may be a pool lane. Dispatch joins both
                // lanes before this stack-bound receiver can go out of scope.
                unsigned sent=0;
                auto publish=[&](const Ensemble::Block& data) noexcept {
                    Result b;b.generation=q.generation;b.tick=q.tick+sent++;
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
                        while(count<Ensemble::span&&input.peek(more)&&(count<beforeEdit||!change.load())&&
                              !more.offline&&more.generation==q.generation&&more.tick==q.tick+count&&
                              (q.tick>frontier||more.tick<=frontier)){
                            input.pop(more);
                            if(more.recall!=finishedRecall)more.count=0;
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
                }catch(const std::exception& e){
                    std::lock_guard<std::mutex> lock(mutex);error=e.what();
                }
                // If a later interval failed, do not replay an earlier one.
                while(sent<count)publish(Ensemble::Block{});
                if(q.offline)delivered.store(q.offlineTicket,std::memory_order_release);
                frameAge+=count-1;
            }
            // Defer graphics during a burst. Keep the pending request for the
            // next drain, with a bound on the time between snapshots.
            if(live)++frameAge;
            if((!live||input.queued()<3||frameAge>=84)&&needFrame.exchange(false)){
                #if defined(RACK_TIME_SCOPE)
                RACK_TIME_SCOPE(display);
                #endif
                frameAge=0;
                try {
                    auto m=vm.frame();std::lock_guard<std::mutex> lock(mutex);meter=std::move(m);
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
        received=std::max(received,first-1);
        while(received<t&&!fatal){
            if(next.tick>received&&next.generation==epoch){
                if(next.tick>t){received=t;break;}
                received=next.tick;window[received%3]=next;next.tick=-1;
                continue;
            }
            if(!output.pop(next)){
                // An overflowing live callback can leave a hole just
                // before a bounce. No worker can deliver a request
                // the host never queued.
                if(!bounce||exiting||received>=submitted)break;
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
    float at(long long n,int c)const{
        if(n<0)return 0.f;
        auto& b=window[(n/48)%3];
        return b.tick==n/48?b.samples[2*(n%48)+c]:0.f;
    }
public:
    explicit Stream(std::string path,Ensemble::Scheduling policy=Ensemble::Scheduling::automatic)
        :vm(std::move(path),policy) {
        worker=std::thread([this]{startup();});
        std::unique_lock<std::mutex> lock(mutex);
        ready.wait(lock,[this]{return started;});
    }
    ~Stream(){exiting=true;wake.signal();if(worker.joinable())worker.join();}
    unsigned version()const{return revision.load();}
    std::string patch(){
        std::lock_guard<std::mutex> lock(mutex);return display;
    }
    void apply(const std::string& raw,const std::string& persistent,bool recall,std::string key={},bool loading=false){
        std::unique_lock<std::mutex> lock(mutex);
        const auto generation=desired.load();
        // Publish the edit gate before reading the producer cursor. A
        // worker acquiring a later request will also see this gate.
        change=true;
        const unsigned boundary=input.published();
        if(recall){
            while(!updates.empty()&&updates.front().generation!=generation)updates.pop_front();
            while(!updates.empty()&&updates.back().boundary==boundary)updates.pop_back();
            key.clear();editsFull=false;
        }
        // Never merge page or level changes across submitted sound.
        const bool merge=!key.empty()&&key==pendingKey&&!updates.empty()&&
            updates.back().generation==generation&&updates.back().boundary==boundary;
        if(!merge&&updates.size()>=129){
            // Never evict an already accepted recall or a pending Strike.
            // Restore the accepted patch in the editor and report overload.
            editsFull=true;++revision;return;
        }
        const auto ticket=recall?++requestedRecall:0;
        const auto deadline=ticket&&loading?Clock::now()+std::chrono::seconds(5):Clock::time_point{};
        if(merge)updates.back().raw=raw;
        else updates.push_back({raw,recall,generation,boundary,ticket,deadline});
        pendingKey=std::move(key);display=persistent;wake.signal();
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
        needFrame=true;wake.signal();std::lock_guard<std::mutex> lock(mutex);
        std::string f;f.swap(meter);return f;
    }
    unsigned misses()const{return overruns.load();}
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
        ++epoch;pending=0;expired.store(-1);input.reset();desired.store(epoch);inputTick=hostPos=0;lastRead=received=submitted=-1;next=Result{};
        for(auto& frame:window)frame=Result{};
        req=Request{};panic=false;
        Result discard;while(output.pop(discard)){}
        wake.signal();
    }
    void event(unsigned char s,unsigned char a,unsigned char b){
        if(s<128||s>=240)return;
        const auto recall=requestedRecall.load(std::memory_order_acquire);
        if(req.recall!=recall){req.recall=recall;req.count=0;panic=false;}
        if(req.count<req.events.size())req.events[req.count++]={s,a,b};
        else panic=true;
    }
    void finishOfflineBlock(){
        // Bounce callbacks can run far ahead of wall time. Leave completed
        // results in the latency queue so the very next callback may be
        // live, even when the host neither pauses nor resets the processor.
        while(pending&&delivered.load(std::memory_order_acquire)!=pending&&!fatal&&!exiting)
            std::this_thread::sleep_for(std::chrono::microseconds(90));
        pending=0;
    }
    void sample(float& l,float& r,float bpm,bool transport,bool offline){
        ++hostPos;
        if(hostPos*1000.>=double(inputTick+1)*rate){
            if(panic){
                req.count=0;
                for(int c=0;c<16;c++)req.events[req.count++]={(unsigned char)(176+c),120,0};
                panic=false;
            }
            req.generation=epoch;req.tick=inputTick++;
            req.tempo=bpm;req.running=transport;req.offline=offline;req.margin=margin;
            if(offline)req.offlineTicket=pending=++issued;
            for(;;){
                if(input.push(req)){submitted=req.tick;req.count=0;wake.signal();break;}
                // A full audio queue did not lose any MIDI as long as
                // the pending messages fit. Carry them forward in order.
                // Only an actual event overflow needs All Sound Off.
                if(!offline||fatal){++overruns;break;}
                std::this_thread::sleep_for(std::chrono::microseconds(90));
            }
        }
        if(hostPos<=delay||fatal){l=r=0;return;}
        double pos=double(hostPos-1-delay)*48000./rate;
        auto n=(long long)pos;auto x=float(pos-double(n));
        if(x==0){
            const auto first=rate==48000.0?n/48:(n-1)/48;
            readUntil(first,n/48,offline);l=at(n,0);r=at(n,1);return;
        }
        readUntil((n-1)/48,(n+2)/48,offline);
        auto cubic=[&](int c){
            auto a=at(n-1,c),b=at(n,c),d=at(n+1,c),e=at(n+2,c);
            return b+0.5f*x*((d-a)+x*((2*a-5*b+4*d-e)+x*(3*(b-d)+e-a)));
        };
        l=cubic(0);r=cubic(1);
    }
};
}
