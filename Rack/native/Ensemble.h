// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Machine.h"
#include <condition_variable>
#include <mutex>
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
    struct Pool {
        using Wires=std::array<double,128*48>;
        std::shared_ptr<Wires> memory=std::make_shared<Wires>();
        std::mutex mutex;
        std::condition_variable changed;
        bool shutdown=false,broken=false;
        unsigned serial=0,finished=0,phase=0,arrived=0;
        std::unique_ptr<Machine> lanes[2];
        std::thread threads[2];
        std::string problem;
        ~Pool(){
            {std::lock_guard<std::mutex> lock(mutex);shutdown=true;changed.notify_all();}
            for(auto& t:threads)if(t.joinable())t.join();
        }
        bool rendezvous(){
            std::unique_lock<std::mutex> lock(mutex);
            if(broken||shutdown)return false;
            const unsigned p=phase;
            if(++arrived==3){++phase;arrived=0;changed.notify_all();return true;}
            if(!changed.wait_for(lock,std::chrono::seconds(2),[&]{return phase!=p||broken||shutdown;})){
                problem="Routing synchronization failed";broken=true;changed.notify_all();
            }
            return !shutdown&&!broken;
        }
        static JSValueRef wait(JSContextRef c,JSObjectRef fn,JSObjectRef,size_t,const JSValueRef[],JSValueRef* ex){
            auto p=static_cast<Pool*>(JSObjectGetPrivate(fn));
            if(!p||!p->rendezvous())*ex=JSValueMakeString(c,JSName("Stopped routing"));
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
            auto cls=JSClassCreate(&def);auto fn=JSObjectMake(c,cls,this);JSClassRelease(cls);
            JSValueRef args[]={JSValueMakeNumber(c,rank),buf,fn};
            JSObjectCallAsFunction(c,method(m,"rackDivide"),nullptr,3,args,&e);m.check(e);
        }
        void fail(const std::string& message){
            std::lock_guard<std::mutex> lock(mutex);
            if(!broken)problem=message;
            broken=true;changed.notify_all();
        }
        void run(int i){
#if defined(__APPLE__)
            pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE,0);
#endif
            unsigned seen=0;
            for(;;){
                std::unique_lock<std::mutex> lock(mutex);
                changed.wait(lock,[&]{return serial!=seen||shutdown;});
                if(shutdown)return;
                seen=serial;lock.unlock();
                try{lanes[i]->render();}
                catch(const std::exception& e){fail(e.what());}
                lock.lock();++finished;changed.notify_all();
            }
        }
        void render(Machine& master,int owner){
            {
                std::lock_guard<std::mutex> lock(mutex);
                if(broken)throw std::runtime_error(problem);
                for(auto& m:lanes)m->io=master.io;
                finished=0;++serial;changed.notify_all();
            }
            try{master.Machine::render();}catch(const std::exception& e){fail(e.what());}
            std::unique_lock<std::mutex> lock(mutex);
            changed.wait(lock,[&]{return finished==2;});
            if(broken)throw std::runtime_error(problem);
            if(owner>0)std::copy_n(lanes[owner-1]->io.begin(),96,master.io.begin());
        }
    };
    std::unique_ptr<Pool> pool;
    bool fresh=true,committed=false;
    int owner=0;
    void connect(){
        for(int i=0;i<2;++i)pool->divide(*pool->lanes[i],i+1);
        pool->divide(*this,0);
        committed=true;
        updateOwner();
    }
    void updateOwner(){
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
public:
    using Machine::Machine;
    void reset(){
        Machine::reset();pool.reset();fresh=true;committed=false;
    }
    std::string patch(const std::string& raw){
        auto value=Machine::patch(raw);
        if(pool){
            for(auto& m:pool->lanes)m->patch(raw);
            if(committed)updateOwner();
        }else if(fresh&&JSValueToBoolean(ctx,call(Pool::method(*this,"rackWide")))){
            // Only allocate workers for a wide, cold patch. Do not move
            // oscillators with live history between contexts during editing.
            auto p=std::make_unique<Pool>();
            for(int i=0;i<2;i++){
                auto& m=p->lanes[i];
                m=std::make_unique<Machine>(root);
                m->open();m->patch(raw);
                p->threads[i]=std::thread([ptr=p.get(),i]{ptr->run(i);});
            }
            pool=std::move(p);
        }
        return value;
    }
    // Intel hosts can incur compilation stalls after the first second of
    // a wide graph. Exercise its three contexts during an idle recall.
    // Keep no rendered sound, envelope, clock, note or display history.
    template<typename Idle> void prepareVoices(Idle idle){
        if(!pool||!fresh||!idle())return;
        auto saved=io;
        io.fill(0);io[97]=1;io[291]=2;
        for(int k=0;k<2048;k++){
            if(k&&!idle())break;
            render();
            if(k%48==47)frame();
        }
        io=saved;
        for(auto& m:pool->lanes){m->io=io;m->reset();}
        Machine::reset();
        committed=false;fresh=true;owner=0;
    }
    void render(){
        if(fresh){
            fresh=false;
            // Offline comparisons always start on the serial full graph.
            if(pool&&io[291]!=0)connect();
        }
        if(committed)pool->render(*this,owner);
        else Machine::render();
    }
    std::string frame(){
        if(!committed)return Machine::frame();
        auto a=pool->lanes[0]->frame(),b=pool->lanes[1]->frame();
        JSValueRef args[]={JSValueMakeString(ctx,JSName(a)),JSValueMakeString(ctx,JSName(b))};
        JSValueRef e=nullptr;
        auto r=JSObjectCallAsFunction(ctx,Pool::method(*this,"rackJoin"),nullptr,2,args,&e);check(e);
        return utf8(ctx,r);
    }
};
}
