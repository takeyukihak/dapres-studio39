// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Machine.h"
#include <condition_variable>
#include <mutex>
#include <atomic>
#include <thread>
#include <chrono>
#if defined(__APPLE__)
#include <pthread/qos.h>
#endif
namespace rack {
// All synchronization lives on the graph side of the host's lock-free pipes.
// Each context owns its own DSP instances. A voltage lane has one writer and
// is read only after every partition has finished the preceding phase.
class Ensemble:public Machine {
public:
    enum class Scheduling { automatic, serial };
    static constexpr unsigned span=8;
    using Block=decltype(Machine::io);
    using Batch=std::array<Block,span>;
    struct Receiver {
        void* context;
        void (*receive)(void*,const Block&) noexcept;
    };
private:
    struct Pool {
        using Wires=std::array<double,128*48*span>;
        Batch requests{},responses{};
        unsigned count=1,destination=0;
        struct Endpoint {Pool* pool;unsigned rank;};
        std::array<Endpoint,3> endpoints{};
        static constexpr unsigned ranks=7, sleeper=8, allSleeper=16;
        std::array<std::atomic<unsigned>,span> completed{};
        std::shared_ptr<Wires> memory=std::make_shared<Wires>();
        std::mutex mutex;
        // An exchange can happen eight times per batch. Wake only the
        // workers waiting for voltages. The dispatcher waits for both
        // workers to finish and the idle workers wait for new work.
        std::condition_variable changed,ready,done;
        bool shutdown=false,broken=false;
        unsigned serial=0,finished=0,phase=0,arrived=0;
        std::unique_ptr<Machine> lanes[2];
        std::thread threads[2];
        std::string problem;
        enum class Task { audio, edit, reset };
        Task task=Task::audio;
#if defined(RACK_TRACE_LANES)
        lanes::Cycle cycle;
        lanes::Span* trace=nullptr;
#endif
        const Receiver* receiver=nullptr;
        const std::string* edit=nullptr;
        ~Pool(){
            {std::lock_guard<std::mutex> lock(mutex);shutdown=true;ready.notify_all();changed.notify_all();}
            for(auto& t:threads)if(t.joinable())t.join();
        }
        bool rendezvous(int slot,bool producer,unsigned rank,unsigned required=7){
#if defined(RACK_TRACE_LANES)
            lanes::Exchange elapsed(producer);
#endif
            if(slot>=0){
                if(unsigned(slot)>=count||rank>=3)return false;
                auto& state=completed[slot];
                // Release every wire written by this lane. The acquire
                // reads the writes of the other lanes in the same slot.
                const auto bit=1u<<rank;
                const auto prior=state.fetch_or(bit,std::memory_order_acq_rel);
                const auto published=prior|bit;
                const bool readyNow=producer||(published&required)==required;
                // A reader waiting for both other ranks cannot use the
                // first arrival. Partial dependencies still wake as soon
                // as any writer arrives, even when both kinds of reader
                // share a slot.
                const bool notify=(prior&sleeper)||
                    ((prior&allSleeper)&&(published&ranks)==ranks);
                if(!notify&&readyNow)return true;
                std::unique_lock<std::mutex> lock(mutex);
#if defined(RACK_TRACE_LANES)
                elapsed.acquired();
#endif
                if(notify)changed.notify_all();
                if(broken||shutdown)return false;
                if(readyNow)return true;
                // Mark under the wait lock and recheck the predicate:
                // a writer that saw no waiter may have just published.
                const auto flag=(required|bit)==ranks?allSleeper:sleeper;
                state.fetch_or(flag,std::memory_order_acq_rel);
                if(!changed.wait_for(lock,std::chrono::seconds(2),[&]{
                    return (state.load(std::memory_order_acquire)&required)==required||broken||shutdown;
                })){
                    problem="Late voltage exchange";broken=true;changed.notify_all();
                }
                return !shutdown&&!broken;
            }
            std::unique_lock<std::mutex> lock(mutex);
#if defined(RACK_TRACE_LANES)
            elapsed.acquired();
#endif
            if(broken||shutdown)return false;
            const unsigned p=phase;
            if(++arrived==3){++phase;arrived=0;changed.notify_all();return true;}
            if(!changed.wait_for(lock,std::chrono::seconds(2),[&]{return phase!=p||broken||shutdown;})){
                problem="Routing synchronization failed";broken=true;changed.notify_all();
            }
            return !shutdown&&!broken;
        }
        static JSValueRef wait(JSContextRef c,JSObjectRef fn,JSObjectRef,size_t n,const JSValueRef args[],JSValueRef* ex){
            auto p=static_cast<Endpoint*>(JSObjectGetPrivate(fn));
            const double x=n>=2?JSValueToNumber(c,args[0],nullptr):-1;
            const int slot=x>=0&&x<span?int(x):-1;
            const double mask=n==3?JSValueToNumber(c,args[2],nullptr):7.;
            const unsigned need=mask>=1.&&mask<=7.?unsigned(mask):7u;
            if(!p||!p->pool->rendezvous(slot,n>=2&&JSValueToBoolean(c,args[1]),p->rank,need))*ex=JSValueMakeString(c,JSName("Stopped routing"));
            return JSValueMakeUndefined(c);
        }
        static void release(void*,void* p){delete static_cast<std::shared_ptr<Wires>*>(p);}
        static JSObjectRef method(Machine& m,const char* name){
            auto c=m.ctx;JSValueRef e=nullptr;
            auto v=JSObjectGetProperty(c,JSContextGetGlobalObject(c),JSName(name),&e);m.check(e);
            auto f=JSValueToObject(c,v,&e);m.check(e);
            if(!f||!JSObjectIsFunction(c,f))throw std::runtime_error("Missing rack scheduler");
            return f;
        }
        void divide(Machine& m,int rank){
            auto c=m.ctx;JSValueRef e=nullptr;
            auto buf=JSObjectMakeTypedArrayWithBytesNoCopy(c,kJSTypedArrayTypeFloat64Array,memory->data(),
                      memory->size()*sizeof(double),release,new std::shared_ptr<Wires>(memory),&e);
            m.check(e);
            auto def=kJSClassDefinitionEmpty;def.callAsFunction=wait;
            endpoints[rank]={this,unsigned(rank)};
            auto cls=JSClassCreate(&def);auto fn=JSObjectMake(c,cls,&endpoints[rank]);JSClassRelease(cls);
            // Handshake keeps either side compatible with older resources.
            JSObjectSetProperty(c,fn,JSName("postProducer"),JSValueMakeBoolean(c,true),
                                kJSPropertyAttributeReadOnly|kJSPropertyAttributeDontDelete,&e);
            m.check(e);
            JSValueRef args[]={JSValueMakeNumber(c,rank),buf,fn};
            JSObjectCallAsFunction(c,method(m,"rackDivide"),nullptr,3,args,&e);m.check(e);
        }
        void fail(const std::string& message){
            std::lock_guard<std::mutex> lock(mutex);
            if(!broken)problem=message;
            broken=true;changed.notify_all();
        }
        void process(Machine& m,unsigned rank){
#if defined(RACK_TRACE_LANES)
            lanes::Work duration(trace,rank);
#endif
            for(unsigned i=0;i<count;i++){
#if defined(RACK_BEFORE_SECOND)
                if(i==1&&rank==destination)RACK_BEFORE_SECOND();
#endif
                m.io=requests[i];m.io[292]=float(i);
                m.render();
                // Only a two-stage independent producer can return this
                // marker. A stopped graph, feedback or final-stage work
                // never posts here. Publish once before advancing slots.
                if(m.io[292]==-1.f){
                    m.io[292]=float(i);
                    if(!rendezvous(int(i),true,rank))
                        throw std::runtime_error("Stopped routing");
                }
                if(destination==rank){
                    // Only Listen writes the output. No other rank may
                    // publish until the dispatch barrier has completed.
                    if(receiver)receiver->receive(receiver->context,m.io);
                    if(!receiver||i+1==count)responses[i]=m.io;
                }
            }
        }
        void run(int i){
#if defined(__APPLE__)
            pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE,0);
#endif
            unsigned seen=0;
            for(;;){
                std::unique_lock<std::mutex> lock(mutex);
                ready.wait(lock,[&]{return serial!=seen||shutdown;});
                if(shutdown)return;
                seen=serial;lock.unlock();
                try{
                    if(task==Task::reset)lanes[i]->reset();
                    else if(task==Task::edit){
                        auto& m=*lanes[i];
                        m.call(m.patchFn,JSValueMakeString(m.ctx,JSName(*edit)));
                    }else process(*lanes[i],unsigned(i+1));
                }
                catch(const std::exception& e){fail(e.what());}
                lock.lock();if(++finished==2)done.notify_one();
            }
        }
        // Finish an edit on all three contexts between render spans.
        // The caller owns the immutable patch until both workers return.
        std::string dispatch(Machine& master,Task operation,int owner=0,unsigned size=0,const std::string* patch=nullptr,
                             const Receiver* sink=nullptr){
            std::string result;
            {
                std::lock_guard<std::mutex> lock(mutex);
                if(broken)throw std::runtime_error(problem);
                task=operation;
                if(task==Task::reset)for(auto& m:lanes)m->io=master.io;
                edit=patch;receiver=sink;
                for(auto& flag:completed)flag.store(0,std::memory_order_relaxed);
                count=size;destination=unsigned(owner);
#if defined(RACK_TRACE_LANES)
                trace=cycle.begin(size);
#endif
                finished=0;++serial;ready.notify_all();
            }
            try{
                if(operation==Task::reset)master.reset();
                else if(operation==Task::edit)result=master.patch(*patch);
                else process(master,0);
            }catch(const std::exception& e){fail(e.what());}
            std::unique_lock<std::mutex> lock(mutex);
            done.wait(lock,[&]{return finished==2;});
#if defined(RACK_TRACE_LANES)
            lanes::finish(trace);trace=nullptr;
#endif
            edit=nullptr;receiver=nullptr;
            if(broken)throw std::runtime_error(problem);
            if(operation==Task::audio)master.io=responses[size-1];
            return result;
        }
    };
    std::unique_ptr<Pool> pool;
    const Scheduling scheduling;
    bool fresh=true,committed=false,batchable=false;
    int owner=0;
    void connect(){
        for(int i=0;i<2;++i)pool->divide(*pool->lanes[i],i+1);
        pool->divide(*this,0);
        committed=true;
        updateOwner();
    }
    void updateOwner(){
        batchable=JSValueToBoolean(ctx,call(Pool::method(*this,"rackCanBatch")));
        auto rank=JSValueToNumber(ctx,call(Pool::method(*this,"rackOwner")),nullptr);
        if(rank!=0&&rank!=1&&rank!=2)throw std::runtime_error("Unknown listener");
        if(owner!=int(rank)){
            // Meter release is a property of Listen, independent of which
            // worker now owns the monitored module.
            auto lane=[&](int i)->Machine&{if(i)return *pool->lanes[i-1];return *this;};
            auto& before=lane(owner);auto& after=lane(int(rank));
            double peak=JSValueToNumber(before.ctx,before.call(Pool::method(before,"rackPeak")),nullptr);
            after.call(Pool::method(after,"rackPeak"),JSValueMakeNumber(after.ctx,peak));
            owner=int(rank);
        }
    }
    bool wide(){
        return scheduling==Scheduling::automatic &&
               JSValueToBoolean(ctx,call(Pool::method(*this,"rackWide")));
    }
    void allocate(const std::string& raw){
        auto p=std::make_unique<Pool>();
        for(int i=0;i<2;i++){
            auto& m=p->lanes[i];
            m=std::make_unique<Machine>(root);
            m->open();m->patch(raw);
            p->threads[i]=std::thread([ptr=p.get(),i]{ptr->run(i);});
        }
        pool=std::move(p);
    }
public:
    explicit Ensemble(std::string dir,Scheduling policy=Scheduling::automatic)
        :Machine(std::move(dir)),scheduling(policy){}
    void reset(){
        // The host may reset after state restoration without resending the
        // patch. Keep the workers and clear their histories together.
        fresh=true;committed=false;batchable=false;owner=0;
        if(pool&&!pool->broken){
            pool->dispatch(*this,Pool::Task::reset);
            if(!wide())pool.reset();
            return;
        }
        auto state=call(resetFn);
        pool.reset();
        if(wide())allocate(utf8(ctx,state));
    }
    std::string patch(const std::string& raw){
        if(committed){
            auto value=pool->dispatch(*this,Pool::Task::edit,owner,0,&raw);
            updateOwner();
            return value;
        }
        auto value=Machine::patch(raw);
        // A cold recall may replace a wide patch with a small one. Leave
        // the worker assignment alone once rendering has started.
        if(fresh&&!wide())pool.reset();
        if(pool){
            for(auto& m:pool->lanes)m->patch(raw);
        }else if(fresh&&wide())allocate(raw);
        return value;
    }
    // Hosts can incur compilation stalls after the first second of
    // a wide graph. Exercise its three contexts during an idle recall.
    // Keep no rendered sound, envelope, clock, note or display history.
    template<typename Idle> std::string prepareVoices(Idle idle,bool batch=false){
        if(!pool||!fresh||!idle())return {};
        std::string panelError;
        auto saved=io;
        io.fill(0);io[97]=1;io[291]=2;
        for(unsigned k=0;k<2048;){
            if(k&&!idle())break;
            // Only batch while the host is waiting for a cold load.
            // Stop at the same meter boundaries as single-step rendering.
            if(batch&&concurrent()){
                const auto n=std::min({span,48-k%48,2048-k});
                std::fill_n(pool->requests.begin(),n,io);
                pool->dispatch(*this,Pool::Task::audio,owner,n);
                k+=n;
            }else{
                render();++k;
            }
            // A failed preview must not discard a valid restored project.
            // Keep processing its voices and report the display failure.
            if(k%48==0&&panelError.empty()){
                try{frame();}
                catch(const std::exception& e){panelError=e.what();}
            }
        }
        io=saved;
        reset();
        return panelError;
    }
    bool concurrent()const{return committed&&batchable;}
    void renderBatch(Batch& data,unsigned n,const Receiver* sink=nullptr){
        if(!n||n>span||!concurrent())throw std::runtime_error("Invalid processing span");
        std::copy_n(data.begin(),n,pool->requests.begin());
        pool->dispatch(*this,Pool::Task::audio,owner,n,nullptr,sink);
        if(!sink)std::copy_n(pool->responses.begin(),n,data.begin());
    }
    void render(){
        if(fresh){
            // Do not partition a cleared silent graph during host pre-roll.
            // The editor can still expand the silent starter into a wide
            // graph before any worker pool exists.
            if(scheduling==Scheduling::automatic&&io[97]==0&&io[98]==0&&
               JSValueToBoolean(ctx,call(Pool::method(*this,"rackIdle")))){
                Machine::render();return;
            }
            fresh=false;
            // A host can switch between bounce and live playback without
            // resetting. Keep each voice on its own worker across both.
            if(pool)connect();
        }
        if(committed){pool->requests[0]=io;pool->dispatch(*this,Pool::Task::audio,owner,1);}
        else Machine::render();
    }
    std::string frame(){
        if(!committed)return Machine::frame();
        // Lane values belong to their own contexts. Keep only the detached
        // strings while the receiving context joins the two panel packets.
        struct Packet {
            JSStringRef text;
            explicit Packet(Machine& lane)
                :text(JSValueToStringCopy(lane.ctx,lane.call(lane.frameFn),nullptr)){
                if(!text)throw std::runtime_error("Missing panel data");
            }
            Packet(const Packet&)=delete;
            Packet& operator=(const Packet&)=delete;
            ~Packet(){JSStringRelease(text);}
        };
        Packet a(*pool->lanes[0]),b(*pool->lanes[1]);
        JSValueRef args[]={JSValueMakeString(ctx,a.text),JSValueMakeString(ctx,b.text)};
        JSValueRef e=nullptr;
        auto r=JSObjectCallAsFunction(ctx,Pool::method(*this,"rackJoin"),nullptr,2,args,&e);check(e);
        return utf8(ctx,r);
    }
};
}
