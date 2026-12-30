// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <algorithm>
#include <ctime>
// Single-stream test only. Each rank writes its own line. The dispatcher
// reads all three after the existing join. Print only after the worker exits.
namespace lanes {
using Time=long long;
inline Time wall(){
    return std::chrono::duration_cast<std::chrono::nanoseconds>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
}
inline Time cpu(){
    timespec t{};
    if(clock_gettime(CLOCK_THREAD_CPUTIME_ID,&t))return -1;
    return t.tv_sec*1000000000LL+t.tv_nsec;
}
struct alignas(64) Lane {
    Time entry=0,exit=0,used=0,exchange=0,lock=0,send=0;
    int transfers=0;
};
inline thread_local Lane* active=nullptr;
struct Span {
    Lane worker[3];
    Time start=0,end=0;
    unsigned size=0;
};
struct Work {
    Time initial=0;
    explicit Work(Span* s,unsigned rank){
        if(!s)return;
        active=&s->worker[rank];
        active->entry=wall();initial=cpu();
    }
    ~Work(){
        if(!active)return;
        const auto stop=cpu();
        active->used=(initial<0||stop<initial)?-1:stop-initial;
        active->exit=wall();active=nullptr;
    }
};
struct Exchange {
    Time start=active?wall():0;
    bool sender=false;
    explicit Exchange(bool producer):sender(producer){}
    void acquired(){if(active)active->lock+=wall()-start;}
    ~Exchange(){
        if(!active)return;
        const auto elapsed=wall()-start;
        active->exchange+=elapsed;
        if(sender)active->send+=elapsed;
        ++active->transfers;
    }
};
struct Cycle {
    Span data;
    Span* begin(unsigned n){
        if(!n||!pacing::recording.load(std::memory_order_relaxed))return nullptr;
        data={};data.size=n;data.start=wall();return &data;
    }
};
struct Total {
    Time wake=0,work=0,run=0,exchange=0,lock=0,send=0,transfers=0;
    Time peakWake=0,peakWork=0,peakRun=0,peakWait=0;
};
inline Total totals[3];
inline Time count=0,steps=0,elapsed=0,slow=0,after=0,errors=0;
inline Span peak;
inline void finish(Span* s){
    if(!s)return;
    s->end=wall();
    auto duration=s->end-s->start;
    ++count;steps+=s->size;elapsed+=duration;
    if(duration>=10000000)++slow;
    if(duration>peak.end-peak.start)peak=*s;
    Time last=s->start;
    for(int i=0;i<3;i++){
        auto& t=totals[i];const auto& w=s->worker[i];
        auto lag=w.entry-s->start,work=w.exit-w.entry;
        if(w.used<0||lag<0||work<w.exchange||w.exit>s->end)++errors;
        t.wake+=lag;t.work+=work;t.run+=w.used;t.exchange+=w.exchange;
        t.lock+=w.lock;t.send+=w.send;t.transfers+=w.transfers;
        t.peakWake=std::max(t.peakWake,lag);t.peakWork=std::max(t.peakWork,work);
        t.peakRun=std::max(t.peakRun,w.used);t.peakWait=std::max(t.peakWait,w.exchange);
        last=std::max(last,w.exit);
    }
    after+=s->end-last;
}
inline bool report(){
    std::cout<<"Lane spans count="<<count<<" steps="<<steps<<" wall_us="<<elapsed/1000
             <<" above_10ms="<<slow<<" join_tail_us="<<after/1000
             <<" peak_us="<<(peak.end-peak.start)/1000<<" peak_steps="<<peak.size
             <<" errors="<<errors<<std::endl;
    for(int i=0;i<3;i++){
        const auto& t=totals[i];const auto& w=peak.worker[i];
        std::cout<<"Lane totals rank="<<i<<" wake_us="<<t.wake/1000<<" work_us="<<t.work/1000
                 <<" cpu_us="<<t.run/1000<<" exchange_us="<<t.exchange/1000
                 <<" lock_us="<<t.lock/1000<<" send_us="<<t.send/1000<<" transfers="<<t.transfers
                 <<" max_wake_us="<<t.peakWake/1000<<" max_work_us="<<t.peakWork/1000
                 <<" max_cpu_us="<<t.peakRun/1000<<" max_exchange_us="<<t.peakWait/1000<<std::endl;
        std::cout<<"Lane slowest rank="<<i<<" wake_us="<<(w.entry-peak.start)/1000
                 <<" work_us="<<(w.exit-w.entry)/1000<<" cpu_us="<<w.used/1000
                 <<" exchange_us="<<w.exchange/1000<<" lock_us="<<w.lock/1000
                 <<" send_us="<<w.send/1000<<std::endl;
    }
    return count&&steps&&!errors;
}
}
