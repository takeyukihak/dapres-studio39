// SPDX-License-Identifier: AGPL-3.0-only
// Compare every reconstructed request to an independent, uncompressed stream.
#include <algorithm>
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstring>
#include <limits>
#include <memory>
#include <thread>
#define RACK_INLINE_STARTER 1
#include "Stream.h"

namespace {
using Queue=rack::History<1024>;
using Request=rack::Request;
static_assert(std::numeric_limits<unsigned>::digits==32);
constexpr unsigned full=rack::Messages::capacity;
constexpr unsigned start=0xfffffd53u;
constexpr unsigned limit=8192;

bool same(const Request& a,const Request& b){
    if(a.generation!=b.generation||a.margin!=b.margin||a.tick!=b.tick||
       a.ticket!=b.ticket||a.recall!=b.recall||a.running!=b.running||
       a.offline!=b.offline||a.covered!=b.covered||
       std::memcmp(&a.tempo,&b.tempo,sizeof(float))||a.midi.count!=b.midi.count)return false;
    if(!a.midi.count)return true;
    if(a.midi.last!=b.midi.last)return false;
    for(unsigned k=0;k<a.midi.count;k++){
        const auto& x=a.midi.events[k];
        const auto& y=b.midi.events[k];
        if(x.status!=y.status||x.a!=y.a||x.b!=y.b||x.edit!=y.edit)return false;
    }
    return true;
}
Request packet(unsigned i,unsigned notes){
    Request p{};
    p.generation=17;p.recall=0x1234fffffffeULL;p.running=true;
    p.covered=true;p.offline=false;p.tempo=112.25f;p.margin=31;
    p.ticket=0x2ffffff00ULL+i;p.tick=0x1ffffff80LL+i;
    p.midi.count=notes;
    p.midi.last=notes?1+(i%std::min(64u,notes)):31;
    for(unsigned k=0;k<notes;k++){
        auto& e=p.midi.events[k];
        e.status=static_cast<unsigned char>(144+(k+i)%16);
        e.a=static_cast<unsigned char>((i*13+k*7)%128);
        e.b=static_cast<unsigned char>((i+k*11)%128);
        e.edit=start+i*full+k;
    }
    return p;
}

bool take(Queue& q,const Request& expected){
    Request actual=packet(12,full);
    if(!q.peekHeader(actual)||actual.tick!=expected.tick||
       actual.offline!=expected.offline||actual.generation!=expected.generation||
       actual.midi.count!=full)return false;
    if(!q.peek(actual)||!same(actual,expected))return false;
    actual.tick=-1;
    if(!q.peek(actual)||!same(actual,expected))return false;
    actual.tick=-1;
    return q.pop(actual)&&same(actual,expected);
}
bool empty(Queue& q,unsigned cursor){
    Request tmp{};
    return q.published()==cursor&&!q.queued()&&!q.before(cursor)&&!q.before(cursor-1)
           &&!q.peekHeader(tmp)&&!q.peek(tmp)&&!q.pop(tmp);
}
bool capacities(Queue& q,unsigned base){
    q.startAt(base);
    if(!empty(q,base))return false;
    // All event slots can still hold a thousand and twenty-four full packets.
    for(unsigned i=0;i<1024;i++)if(!q.push(packet(i,full)))return false;
    if(q.push(packet(1024,full))||q.published()!=base+1024||q.queued()!=1024)return false;
    for(unsigned i=0;i<1024;i++){
        if(!take(q,packet(i,full))||!q.push(packet(i+1024,full)))return false;
    }
    for(unsigned i=1024;i<2048;i++)if(!take(q,packet(i,full)))return false;
    if(!empty(q,base+2048))return false;
    // An empty covered tick needs no event slots after a refused push.
    for(unsigned i=0;i<1024;i++)if(!q.push(packet(i,full)))return false;
    if(q.push(packet(1024,8))||!q.push(packet(1024,0)))return false;
    for(unsigned i=0;i<1025;i++)if(!take(q,packet(i,i<1024?full:0)))return false;
    if(!empty(q,base+3073))return false;
    // Uncovered and offline ticks still reserve a full packet.
    for(unsigned mode=0;mode<2;mode++){
        q.startAt(base);
        for(unsigned i=0;i<=1024;i++){
            auto p=packet(i,0);p.covered=mode==1;p.offline=mode==1;
            if(q.push(p)!=(i<1024))return false;
        }
        for(unsigned i=0;i<1024;i++){
            auto p=packet(i,0);p.covered=mode==1;p.offline=mode==1;
            if(!take(q,p))return false;
        }
    }
    q.startAt(base);
    // Only the head carries a gesture. Keep the page full while both
    // cursors wrap and the head advances through the same continuous run.
    for(unsigned i=0;i<limit;i++)if(!q.push(packet(i,i?0:full)))return false;
    if(q.push(packet(limit,0)))return false;
    for(unsigned i=0;i<2*limit;i++){
        if(i<limit){
            if(q.published()!=base+limit+i||q.queued()!=limit||
               q.before(base+limit+i)!=limit||q.before(base+i+19)!=19||
               q.before(base+i-1)!=0)return false;
        }
        if(!take(q,packet(i,i?0:full)))return false;
        if(i<limit&&!q.push(packet(limit+i,0)))return false;
    }
    if(!empty(q,base+2*limit))return false;
    // Reset with an unread partial run, then reuse the same logical cursor.
    for(unsigned i=0;i<100;i++)if(!q.push(packet(i,i==30?3:0)))return false;
    q.startAt(base);
    return empty(q,base)&&q.push(packet(700,1))&&take(q,packet(700,1))&&empty(q,base+1);
}

unsigned mix(unsigned n){
    n^=n>>16;n*=0x7feb352dU;n^=n>>15;n*=0x846ca68bU;
    return n^(n>>16);
}
Request varied(unsigned i,unsigned seed){
    // Single-field interruptions force boundaries independent of note traffic.
    const unsigned x=mix(seed+i/71);
    auto p=packet(i,i%71?0:x%(full+1));
    switch(i%71){
        case 4:p.generation+=1+x%13;break;
        case 10:p.recall+=1+x;break;
        case 16:p.margin+=1+x%101;break;
        case 22:p.tempo+=float(1+x%11)/8;break;
        case 28:p.tick+=1+x%7;break;
        case 34:p.ticket+=1+x%17;break;
        case 40:p.running=false;break;
        case 46:p.offline=true;break;
        case 52:p.covered=false;break;
        case 58:p=packet(i,full);break;
        case 64:p.tempo=0.f;break;
        case 65:p.tempo=-0.f;break;
    }
    return p;
}
bool randomOrder(Queue& q,unsigned seed){
    q.startAt(start);
    constexpr unsigned count=65536;
    unsigned rd=0,wr=0;
    while(rd<count){
        const auto n=1+mix(seed+rd)%1536;
        for(unsigned j=0;j<n&&wr<count;j++){
            if(!q.push(varied(wr,seed)))break;
            ++wr;
        }
        if(rd==wr||q.queued()!=wr-rd||q.published()!=start+wr||
           q.before(start+wr)!=wr-rd||q.before(start+rd-1))return false;
        const auto k=std::min(wr-rd,1+mix(seed+wr)%850);
        for(unsigned j=0;j<k;j++,rd++)if(!take(q,varied(rd,seed)))return false;
    }
    return empty(q,start+count);
}
constexpr unsigned eventLimit=131072;
static_assert(full==128&&eventLimit==1024*full);

// Independently exhaust the tick ring while changing control data on every
// tick. Keep it full as both rings cross their respective storage boundaries.
Request dense(unsigned i,unsigned seed){
    auto p=packet(i,1+(mix(i+seed)%15));
    p.tempo=85.f+float(i%8192)/128.f;
    return p;
}
bool denseOrder(Queue& q,unsigned seed){
    const unsigned base=seed?start:0;
    q.startAt(base);
    for(unsigned i=0;i<limit;i++)if(!q.push(dense(i,seed)))return false;
    for(unsigned i=0;i<3*limit;i++){
        if(q.queued()!=limit||q.published()!=base+limit+i||q.push(packet(limit+i,0))||
           q.before(base+i+limit)!=limit||q.before(base+i-1)!=0||
           !take(q,dense(i,seed))||!q.push(dense(limit+i,seed)))return false;
    }
    for(unsigned i=3*limit;i<4*limit;i++)if(!take(q,dense(i,seed)))return false;
    return empty(q,base+4*limit);
}

// Leave one fewer event slot than the rejected request needs. Neither
// refusing it nor publishing an empty covered tick can consume those slots.
bool boundaries(Queue& q,unsigned base){
    for(unsigned free:{0u,1u,7u,31u,63u,64u,65u,127u}){
        q.startAt(base);
        for(unsigned i=0;i<1023;i++)if(!q.push(packet(i,full)))return false;
        if(!q.push(packet(1023,full-free))||q.push(packet(1024,free+1)))return false;
        for(unsigned mode=0;mode<3;mode++){
            auto r=packet(1024,0);r.covered=(mode==1);r.offline=(mode!=0);
            if(q.push(r))return false;
        }
        if(q.queued()!=1024||q.published()!=base+1024||
           !q.push(packet(1024,0))||!q.push(packet(1025,free))||
           q.push(packet(1026,1))||q.before(base+1026)!=1026)return false;
        if(!take(q,packet(0,full))||!q.push(packet(1026,full)))return false;
        for(unsigned i=1;i<1023;i++)if(!take(q,packet(i,full)))return false;
        if(!take(q,packet(1023,full-free))||!take(q,packet(1024,0))||
           !take(q,packet(1025,free))||!take(q,packet(1026,full))||
           !empty(q,base+1027))return false;
    }
    return true;
}

Request mixed(unsigned i,unsigned seed){
    const auto x=mix(i+seed);
    const unsigned counts[]={0,1,2,7,31,63,64,65,117,127,128,x%129};
    auto p=packet(i,counts[x%12]);
    p.tempo=60.f+float((x>>8)%32768)/128.f;
    p.generation+=i/6529;
    p.recall+=i/4211;
    p.running=(x&1024)!=0;
    p.covered=(x%9)!=0;
    p.offline=(x%17)==0;
    return p;
}
unsigned charge(const Request& p){
    return p.covered&&!p.offline?p.midi.count:full;
}
// Use absolute counts outside the queue. Repeatedly fill to the next
// refusal, then free uneven prefixes, crossing packet and tick boundaries
// at different times. The first wrap may occur in the middle of a packet.
bool mixedOrder(Queue& q,unsigned seed){
    constexpr unsigned count=65536;
    const unsigned base=seed==0?0u:seed==1?0xffff0001u:0xfffffffdu;
    q.startAt(base);
    unsigned rd=0,wr=0,used=0,refusals=0;
    while(rd<count){
        while(wr<count){
            const auto p=mixed(wr,seed);
            const bool fits=wr-rd<limit&&charge(p)<=eventLimit-used;
            if(q.push(p)!=fits)return false;
            if(!fits){++refusals;break;}
            used+=charge(p);++wr;
        }
        if(rd==wr||q.queued()!=wr-rd||q.published()!=base+wr||
           q.before(base+wr)!=wr-rd||q.before(base+rd-1))return false;
        const auto batch=std::min(wr-rd,1+mix(rd+seed)%503);
        for(unsigned i=0;i<batch;i++,rd++){
            const auto p=mixed(rd,seed);
            if(charge(p)>used||!take(q,p))return false;
            used-=charge(p);
        }
    }
    return refusals>0&&used==0&&empty(q,base+count);
}

template<class Generate>
bool concurrent(Queue& q,unsigned seed,Generate make){
    using Clock=std::chrono::steady_clock;
    constexpr unsigned count=200000;
    const auto until=Clock::now()+std::chrono::seconds(20);
    std::atomic<bool> stop{false};
    auto expired=[&]{return stop.load()||Clock::now()>=until;};
    q.startAt(start);
    std::thread producer([&]{
        for(unsigned i=0;i<count;i++){
            auto v=make(i,seed);
            while(!q.push(v)){
                if(expired()){stop=true;return;}
                std::this_thread::yield();
            }
            if((i&255u)==0&&expired()){stop=true;return;}
        }
    });
    unsigned read=0;
    for(;read<count;read++){
        if((read&255u)==0&&expired())break;
        Request actual{};
        while(!q.peek(actual)&&!expired())std::this_thread::yield();
        const auto expected=make(read,seed);
        if(!same(actual,expected)||!take(q,expected))break;
    }
    stop=true;
    producer.join();
    return read==count&&empty(q,start+count);
}
}
namespace {
using PlaybackQueue=rack::PlaybackHistory<1024>;
constexpr unsigned extraStart=0xfffffffbu;
#define REQUIRE(x) do{if(!(x)){std::fprintf(stderr,"PlaybackHistory failure at line %d: %s\n",__LINE__,#x);return false;}}while(false)
Request continuous(unsigned n,unsigned size,unsigned id=0){
    auto p=packet(id,size);
    p.tick=0x100000000ll+n;
    p.ticket=0xffffffffffffff00ull+n;
    return p;
}
template<class Q> bool compareOne(Q& q,const Request& want){
    Request head=packet(13,full);
    REQUIRE(q.peekHeader(head));
    const auto untouched=packet(13,full);
    Request expected=untouched;
    static_cast<rack::RequestHeader&>(expected)=want;
    REQUIRE(same(head,expected));
    for(unsigned j=0;j<2;++j){
        Request check=packet(11,full);
        REQUIRE(q.peek(check)&&same(check,want));
    }
    Request out=packet(15,full);
    REQUIRE(q.pop(out)&&same(out,want));
    // Force subsequent repeats to use an independent, unmodified copy.
    out.midi.release(0xfedcba98u);
    return true;
}
template<class Q> bool verifyEmpty(Q& q,unsigned end){
    Request scratch{};
    return q.published()==end&&q.queued()==0&&q.before(end)==0&&q.before(end-1)==0&&
        !q.peek(scratch)&&!q.peekHeader(scratch)&&!q.pop(scratch);
}
bool longRun(PlaybackQueue& q){
    constexpr unsigned length=65536;
    for(unsigned size:{0u,1u,64u,128u}){
        q.startAt(extraStart);
        for(unsigned i=0;i<length;++i)REQUIRE(q.push(continuous(i,size,7),nullptr));
        REQUIRE(q.queued()==length&&q.published()==extraStart+length);
        for(unsigned i=0;i<length;++i){
            const auto read=extraStart+i;
            REQUIRE(q.before(read-1)==0&&q.before(read)==0&&q.before(extraStart+length)==length-i);
            REQUIRE(q.before(read+std::min(13u,length-i))==std::min(13u,length-i));
            REQUIRE(compareOne(q,continuous(i,size,7)));
            // Overflow physical storage while the previous packet exists
            // only in the consumer's private copy. Continue the same run.
            if(i==length/2)for(unsigned k=0;k<32768;++k)
                REQUIRE(q.push(continuous(length+k,size,7),nullptr));
        }
        for(unsigned i=length;i<length+32768;++i)REQUIRE(compareOne(q,continuous(i,size,7)));
        REQUIRE(verifyEmpty(q,extraStart+length+32768));
    }
    std::puts("PlaybackHistory identical MIDI 0/1/64/128, logical=393216, ticket/cursor wrap and drained-head repeats matched");
    return true;
}
Request changes(unsigned i,unsigned shift){
    auto p=continuous(i,64,shift);
    const auto key=(i/31)%23;
    if(i%31<9)return p;
    switch(key){
        case 0:p.midi.events[63].a^=1;break;
        case 1:p.midi.events[0].b^=1;break;
        case 2:p.midi.events[17].status^=1;break;
        case 3:++p.midi.events[46].edit;break;
        case 4:p.midi.last^=3;break;
        case 5:p.midi.count=63;p.midi.last=1;break;
        case 6:++p.generation;break;
        case 7:++p.margin;break;
        case 8:++p.recall;break;
        case 9:p.running=false;break;
        case 10:p.offline=true;break;
        case 11:p.covered=false;break;
        case 12:p.tick+=4;break;
        case 13:p.ticket+=4;break;
        case 14:p.tempo=0.;break;
        case 15:p.tempo=i%31<18?0.f:-0.f;break;
        case 16:{unsigned v=i%31<18?0x7fc00007u:0x7fc00008u;std::memcpy(&p.tempo,&v,4);break;}
        case 17:p.tick=-1;break;
        case 18:p.tick-=int(i%31);break;
        case 19:p.midi.release(0xfffffffau);break;
        case 20:p=continuous(i,128,shift);break;
        case 21:p=continuous(i,0,shift);break;
        case 22:p.midi.events[63].edit=17;break;
    }
    return p;
}
bool interruptions(PlaybackQueue& q){
    q.startAt(start);
    std::deque<Request> reference;
    unsigned n=0,read=0,refused=0;
    constexpr unsigned length=131072;
    while(read<length){
        while(n<length){
            auto p=changes(n,7);
            if(!q.push(p,nullptr)){++refused;break;}
            reference.push_back(p);++n;
        }
        REQUIRE(!reference.empty()&&q.queued()==reference.size()&&q.published()==start+n);
        REQUIRE(q.before(start+n)==reference.size()&&!q.before(start+read-1));
        const auto remove=std::min(n-read,1+(mix(read)%845));
        for(unsigned i=0;i<remove;++i){
            REQUIRE(compareOne(q,reference.front()));reference.pop_front();++read;
        }
    }
    REQUIRE(refused>0&&reference.empty()&&verifyEmpty(q,start+length));
    std::printf("PlaybackHistory 23 field changes with repeats, logical=%u refusals=%u matched\n",length,refused);
    return true;
}
bool pressure(PlaybackQueue& q){
    auto host=std::make_unique<rack::direct::Playback>();
    q.startAt(extraStart);
    host->published.store(static_cast<unsigned long long>(extraStart)<<32);
    unsigned n=0,rd=0,used=0,refused=0;
    constexpr unsigned count=65536;
    auto distinct=[](unsigned i){
        auto p=mixed(i,917);
        p.ticket=2ull*i+123; // No two ticks can share an admission.
        return p;
    };
    while(rd<count){
        while(n<count){
            auto p=distinct(n);
            const bool fits=n-rd<limit&&charge(p)<=eventLimit-used;
            const auto before=host->boundary();
            REQUIRE(q.push(p,host.get())==fits);
            REQUIRE(host->boundary()==before+unsigned(fits)&&host->admitted==fits);
            if(!fits){++refused;break;}
            used+=charge(p);++n;
        }
        REQUIRE(rd<n&&q.published()==extraStart+n&&host->boundary()==extraStart+n);
        const auto remove=std::min(n-rd,1+mix(rd+27)%711);
        for(unsigned i=0;i<remove;++i,++rd){
            auto p=distinct(rd);REQUIRE(compareOne(q,p));used-=charge(p);
        }
    }
    REQUIRE(refused>0&&!used&&verifyEmpty(q,extraStart+count));
    q.startAt(host->boundary());const auto base=host->boundary();
    // Every physical slot is occupied. A logical repeat must still admit
    // one tick. A differing event cannot overwrite the unconsumed head.
    for(unsigned i=0;i<1024;++i)REQUIRE(q.push(continuous(i,full,i),host.get()));
    for(unsigned i=1024;i<8192;++i)REQUIRE(q.push(continuous(i,full,1023),host.get())&&host->admitted);
    const auto changed=continuous(8192,full,1024);
    REQUIRE(!q.push(changed,host.get())&&!host->admitted&&host->boundary()==base+8192);
    REQUIRE(compareOne(q,continuous(0,full,0))&&q.push(changed,host.get()));
    for(unsigned i=1;i<8192;++i)REQUIRE(compareOne(q,continuous(i,full,std::min(i,1023u))));
    REQUIRE(compareOne(q,changed)&&verifyEmpty(q,base+8193)&&host->boundary()==base+8193);
    // Empty events isolate the independent physical header limit.
    q.startAt(0);
    for(unsigned i=0;i<limit;++i){auto p=continuous(i,0);p.tempo=float(i);REQUIRE(q.push(p,nullptr));}
    REQUIRE(!q.push(continuous(limit,0),nullptr));
    for(unsigned i=0;i<limit;++i){auto p=continuous(i,0);p.tempo=float(i);REQUIRE(compareOne(q,p));}
    REQUIRE(verifyEmpty(q,limit));
    std::printf("PlaybackHistory independent mixed budget=%u distinct=%u refused=%u, full repeats, 8192 headers and admission matched\n",eventLimit,count,refused);
    return true;
}
bool resetRuns(PlaybackQueue& q){
    for(unsigned reset=0;reset<32;++reset){
        const auto base=reset%2?extraStart:start;
        q.startAt(base);
        REQUIRE(verifyEmpty(q,base));
        for(unsigned i=0;i<2600;++i)REQUIRE(q.push(continuous(i,128,reset),nullptr));
        for(unsigned i=0;i<1700;++i)REQUIRE(compareOne(q,continuous(i,128,reset)));
        q.startAt(base);
        auto head=continuous(1700,128,reset);
        REQUIRE(q.push(head,nullptr)&&compareOne(q,head)&&verifyEmpty(q,base+1));
    }
    auto pages=std::make_unique<rack::Requests>();unsigned published=0;
    for(unsigned reset=0;reset<48;++reset){
        pages->acquire();REQUIRE(pages->valid());
        for(unsigned i=0;i<2200;++i)REQUIRE(pages->push(continuous(i,64,reset)));
        published+=2200;
        for(unsigned i=0;i<600;++i)REQUIRE(compareOne(*pages,continuous(i,64,reset)));
        pages->reset();REQUIRE(!pages->valid());
        for(unsigned i=0;i<600;++i)REQUIRE(pages->push(continuous(i,64,reset+100)));
        published+=600;
        REQUIRE(compareOne(*pages,continuous(600,64,reset)));
        pages->reset();pages->acquire();
        REQUIRE(pages->valid()&&verifyEmpty(*pages,published));
    }
    std::puts("PlaybackHistory 32 pending-run resets and 96 page changes while consumer retained old page matched");
    return true;
}
Request processPacket(unsigned i,unsigned seed){
    if(i<20000)return continuous(i,full,seed);
    const auto block=(i-20000)/16384,phase=(i-20000)%16384;
    if(phase<7000)return continuous(i,(block%2)?1:128,block+seed);
    return phase<12288?changes(i,seed):mixed(i,seed);
}
bool racing(PlaybackQueue& q,unsigned seed){
    using Clock=std::chrono::steady_clock;
    constexpr unsigned length=262144;
    q.startAt(start);
    std::atomic<bool> stop{false};
    const auto deadline=Clock::now()+std::chrono::seconds(30);
    auto aborting=[&](){return stop.load()||Clock::now()>=deadline;};
    std::thread producer([&]{
        for(unsigned i=0;i<length;++i){
            auto item=processPacket(i,seed);
            while(!q.push(item,nullptr)){
                if(aborting()){stop=true;return;}
                std::this_thread::yield();
            }
            if((i&127)==0&&aborting()){stop=true;return;}
        }
    });
    while(q.published()-start<18000&&!aborting())std::this_thread::yield();
    unsigned read=0;
    for(;read<length&&!aborting();++read){
        while(!q.queued()&&!aborting())std::this_thread::yield();
        if(aborting()||!compareOne(q,processPacket(read,seed)))break;
        if((mix(read+seed)&127)==0)std::this_thread::yield();
    }
    stop=true;producer.join();
    REQUIRE(read==length&&verifyEmpty(q,start+length));
    std::printf("PlaybackHistory SPSC seed=%u logical=%u mismatches=0\n",seed,length);
    return true;
}
int testRuns(){
    auto q=std::make_unique<PlaybackQueue>();
    if(!longRun(*q))return 21;
    if(!interruptions(*q))return 22;
    if(!pressure(*q))return 23;
    if(!resetRuns(*q))return 24;
    for(unsigned seed:{0u,1u,0xcafebabeu})if(!racing(*q,seed))return 25;
    return 0;
}
#undef REQUIRE
}
int main(){
    auto q=std::make_unique<Queue>();
    for(unsigned seed:{0u,1u,0xcafebabeu}){
        if(!capacities(*q,seed==0?0:start))return 2;
        if(!randomOrder(*q,seed))return 3;
        if(!concurrent(*q,seed,varied))return 4;
        if(!denseOrder(*q,seed))return 5;
        if(!boundaries(*q,seed?start:0))return 6;
        if(!mixedOrder(*q,seed))return 7;
        if(!concurrent(*q,seed,mixed))return 8;
        std::printf("seed=%u fullPackets=1024 logical=8192 random=65536 concurrent=200000 events=131072 dense=32768 boundaries=8 mixed=65536 mixedConcurrent=200000 differences=0\n",seed);
    }
    return testRuns();
}
