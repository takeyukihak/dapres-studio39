// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <thread>
#include <chrono>
#include <cstring>
namespace {
std::atomic<bool> hold{false},waiting{false},afterEdits{false};
void afterGate(const std::atomic<bool>& exiting){
    if(!afterEdits)return;
    waiting=true;
    while(afterEdits&&!exiting)std::this_thread::sleep_for(std::chrono::microseconds(100));
    waiting=false;
}
std::atomic<unsigned> untilPause{0};
void workerGate(const std::atomic<bool>& exiting){
    if(untilPause&&--untilPause==0)hold=true;
    if(!hold)return;
    waiting=true;
    while(hold&&!exiting)std::this_thread::sleep_for(std::chrono::microseconds(100));
    waiting=false;
}
}
// Count only real render calls. A discarded request costs no render slot.
static std::atomic<unsigned> remainingRenders{0};
static void countRender(const char* section){
    if(remainingRenders&&std::strcmp(section,"audioSpan")==0&&--remainingRenders==0)hold=true;
}
#define RACK_TIME_SCOPE(section) countRender(#section)
#define RACK_WORKER_TEST workerGate
#define RACK_AFTER_EDITS afterGate
#include "Stream.h"
#undef RACK_TIME_SCOPE
#undef RACK_WORKER_TEST
#undef RACK_AFTER_EDITS
#include <iostream>
#include <vector>
// Pause the worker, never the host. This reproduces a specific queue
// depth independently of timer jitter or the number of available cores.
static int interruption(const char* path,bool overflow,int bursts=0,int pause=85,int burst=65){
    auto live=std::make_unique<rack::Stream>(path);
    // 192 gives an integral number of internal 48-frame intervals.
    int delay=live->prepare(48000,192);
    if(delay%48)return 20;
    hold=true;live->snapshot();
    for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
    if(!waiting){hold=false;return 21;}
    int missed=overflow?int(rack::Requests::capacity)+44:pause;
    int end=delay+missed*48;
    for(int k=0;k<end;k++){
        if(k==240)live->event(144,52,115);
        float l,r;live->sample(l,r,110,true,false);
    }
    for(int b=0;b<bursts;++b){
        // Let the graph process exactly 64 steps between interruptions.
        untilPause=64;hold=false;
        for(int k=0;(untilPause||!waiting)&&k<4000;++k)
            std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(untilPause||!waiting){untilPause=0;hold=false;return 36;}
        for(int k=0;k<burst*48;k++){
            float l,r;live->sample(l,r,110,true,false);
        }
        end+=burst*48;missed+=burst;
    }
    hold=false;
    if(!overflow&&live->misses()!=unsigned(missed))return 22;
    if(overflow&&live->misses()<=unsigned(missed))return 23;
    auto ref=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
    if(delay!=ref->prepare(48000,192))return 20;
    double energy=0;
    int tail=bursts?9600:4800;
    for(int k=0;k<end+tail;k++){
        if(k==240)ref->event(144,52,115);
        float l,r,a,b;
        ref->sample(a,b,110,true,true);
        if(k<end)continue;
        live->sample(l,r,110,true,true);
        if(!std::isfinite(l+r))return 24;
        if(!overflow&&(l!=a||r!=b))return 25;
        energy+=l*l+r*r;
    }
    live->finishOfflineBlock();
    if(!overflow&&(live->misses()!=unsigned(missed)||energy<.0001))return 26;
    if(bursts==2)std::cout<<"Three interruptions ("<<pause<<" + "<<burst<<" + "<<burst<<" ms): 9600 recovered stereo frames matched"<<std::endl;
    else if(bursts)std::cout<<"Two interruptions ("<<pause<<" + "<<burst<<" ms): 9600 recovered stereo frames matched"<<std::endl;
    else if(overflow)std::cout<<"Input overflow: bounce completed"<<std::endl;
    else std::cout<<pause<<" ms interruption: 4800 recovered stereo frames matched"<<std::endl;
    return 0;
}
// A 4 ms callback supplies exactly four render slots. The worker can
// repeatedly reach the end of the expired region while remaining silent.
// Keep the host live through the interruption and the return of headroom.
static int sustainedPlayback(const char* path){
    auto s=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
    int delay=s->prepare(48000,192);
    auto waitForGate=[]{
        for(int i=0;i<4000&&(remainingRenders||!waiting);i++)
            std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(waiting&&!remainingRenders)return true;
        remainingRenders=0;hold=false;return false;
    };
    hold=true;s->snapshot();
    if(!waitForGate())return 95;
    double energy=0;
    auto play=[&](int frames){
        for(int k=0;k<frames;k++){
            float l,r;s->sample(l,r,110,true,false);
            energy+=l*l+r*r;
        }
    };
    s->event(144,52,115);play(delay+8*48);
    for(int i=0;i<249;i++){
        remainingRenders=i?4:7;hold=false;
        if(!waitForGate())return 96;
        play(192);
    }
    const unsigned lost=s->misses();
    const double during=energy;energy=0;
    for(int i=0;i<25;i++){
        remainingRenders=i?4:8;hold=false;
        if(!waitForGate())return 97;
        play(192);
    }
    hold=false;
    std::cout<<"Live recovery: missed "<<lost<<" of 1004 intervals, "
             <<s->misses()-lost<<" of 100 after headroom returned"<<std::endl;
    if(lost!=356||s->misses()!=lost||!std::isfinite(during+energy)||
       during<.0001||energy<.0001)return 98;
    return 0;
}
// A strike issued immediately after prepare must be audible even when
// the worker has not yet processed the host reset. No transport or MIDI.
static int strikeAfterPrepare(const char* path){
    auto s=std::make_unique<rack::Stream>(path);
    auto p=s->patch();
    if(p.empty()||p.back()!='}')return 27;
    const auto strike=p.substr(0,p.size()-1)+",\"actions\":[{\"strike\":\"n2\"}]}";
    std::vector<float> reference;
    for(int pass=0;pass<4;++pass){
        float l,r;
        if(pass==0||pass==3){
            s->prepare(48000,127);
            // Process one silent interval to observe the reset first.
            for(int i=0;i<48;++i)s->sample(l,r,110,false,true);
            s->finishOfflineBlock();
        }
        // Also stop between the edit check and consuming a request.
        // Send a Strike first, then a full 48-frame interval.
        if(pass==3)afterEdits=true;
        else hold=true;
        s->snapshot();
        for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(!waiting){hold=false;afterEdits=false;return 28;}
        if(pass==1)s->prepare(48000,127);
        s->apply(strike,p,false);
        if(pass==2)s->prepare(48000,127);
        hold=false;
        double energy=0;
        for(int i=0;i<9600;++i){
            s->sample(l,r,110,false,true);
            if(pass==3&&i==47)afterEdits=false;
            if(!pass){reference.push_back(l);reference.push_back(r);}
            else if(pass!=2&&(l!=reference[i*2]||r!=reference[i*2+1])){afterEdits=false;return 29;}
            energy+=l*l+r*r;
        }
        s->finishOfflineBlock();
        if((pass==2?energy!=0:!(energy>.0001))||!s->status().empty()||s->patch()!=p)return 30;
    }
    std::cout<<"Strike after prepare: 19200 stereo frames matched, prior strike cleared, interval order verified"<<std::endl;
    return 0;
}
// The smallest triggering case is a recall, Strike and 129 level edits
// pending before the first sample. Also exercise the hard queue limit
// with non-coalescible messages and an explicit rejection.
static int strikeDuringEdits(const char* path){
    auto s=std::make_unique<rack::Stream>(path);
    auto p=s->patch();
    auto start=p.find("\"volume\":");
    if(start==std::string::npos||p.back()!='}')return 38;
    start+=9;
    auto suffix=p.substr(p.find_first_of(",}",start)),prefix=p.substr(0,start);
    auto strike=p.substr(0,p.size()-1)+",\"actions\":[{\"strike\":\"n2\"}]}";
    std::vector<float> reference;
    for(int pass=0;pass<4;++pass){
        s->prepare(48000,127);
        hold=true;s->snapshot();
        for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(!waiting){hold=false;return 39;}
        auto initial=s->version();
        s->apply(p,p,true);
        s->apply(strike,p,false);
        if(pass==3){
            for(int i=0;i<127;++i)s->apply(p,p,false);
            auto muted=prefix+"0"+suffix;
            s->apply(muted,muted,false);
            if(s->patch()!=p){hold=false;return 40;}
        }else if(pass){
            int count=pass==1?129:512;
            for(int i=1;i<=count;++i){
                auto edit=i==count?p:prefix+std::to_string((i%101)/100.)+suffix;
                s->apply(edit,edit,false,prefix+suffix);
            }
        }
        hold=false;
        double energy=0;
        for(int k=0;k<9600;++k){
            float l,r;s->sample(l,r,110,false,true);
            if(!pass){reference.push_back(l);reference.push_back(r);}
            else if(l!=reference[2*k]||r!=reference[2*k+1])return 41;
            energy+=l*l+r*r;
        }
        s->finishOfflineBlock();
        auto message=s->status();
        if(s->version()!=initial+(pass==3?2u:1u)||s->patch()!=p||!(energy>.0001))return 42;
        if(pass==3?message.find("queue full")==std::string::npos:!message.empty())return 43;
        if(!s->status().empty())return 44;
    }
    std::cout<<"Recall and Strike across edit bursts: 28800 stereo frames matched, overload reported"<<std::endl;
    return 0;
}
// A full request pipe must not turn off every MIDI channel. Compare
// the first playable interval with a normal attack. No host transport.
static int noteAfterOverflow(const char* path){
    auto s=std::make_unique<rack::Stream>(path);
    std::vector<float> reference;
    for(int pass=0;pass<5;++pass){
        int delay=s->prepare(48000,192);
        if(pass){
            hold=true;s->snapshot();
            for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            if(!waiting){hold=false;return 31;}
            const int beyond=int(rack::Requests::capacity)+44;
            const int end=delay+beyond*48;
            for(int k=0;k<end;k++){
                if((pass==1&&k==240)||(pass==2&&k==end-96))s->event(144,52,115);
                // A real MIDI overflow still requires the emergency release.
                if(pass==4&&k==end-96)for(int i=0;i<65;i++)s->event(144,52,115);
                float l,r;s->sample(l,r,110,false,false);
            }
            hold=false;
            if(s->misses()<=unsigned(beyond))return 32;
        }
        double energy=0;
        for(int k=0;k<delay+4800;k++){
            if(!k&&(!pass||pass==3))s->event(144,52,115);
            float l,r;s->sample(l,r,110,false,true);
            if(k<delay)continue;
            if(!pass){reference.push_back(l);reference.push_back(r);}
            else if(pass<4&&(l!=reference[2*(k-delay)]||r!=reference[2*(k-delay)+1]))return 33;
            energy+=l*l+r*r;
        }
        s->finishOfflineBlock();
        if(pass==4?energy!=0:!(energy>.0001))return 34;
        auto status=s->status();
        if(pass?status.find("overrun")==std::string::npos:!status.empty())return 35;
    }
    std::cout<<"MIDI before, during and after overflow: 14400 stereo frames matched, panic verified"<<std::endl;
    return 0;
}
// A worker can miss only the first sample of an interval. Sampling at a
// fractional position may request the next interval before it starts.
// Compare the very first available sample, also while still playing live.
static int partialInterval(const char* path){
    using namespace std::chrono;
    int frames=0;
    for(int rate:{44100,48000,96000}){
        for(bool resumeLive:{false,true}){
            // Only the test stream should be present when the worker
            // gate is armed. Render the reference to completion first.
            auto ref=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
            const int delay=ref->prepare(rate,192);
            const int end=delay+(rate*85+999)/1000+(rate==48000?1:0);
            std::vector<float> expected;
            for(int k=0;k<end+rate/10;k++){
                if(k==rate/200)ref->event(144,52,115);
                float a,b;ref->sample(a,b,110,true,true);
                if(k>=end){expected.push_back(a);expected.push_back(b);}
            }
            ref->finishOfflineBlock();
            if(!ref->status().empty())return 45;
            ref.reset();
            auto s=std::make_unique<rack::Stream>(path);
            if(delay!=s->prepare(rate,192))return 45;
            hold=true;s->snapshot();
            for(int k=0;!waiting&&k<4000;k++)std::this_thread::sleep_for(milliseconds(1));
            if(!waiting){hold=false;return 46;}
            for(int k=0;k<end;k++){
                if(k==rate/200)s->event(144,52,115);
                float l,r;s->sample(l,r,110,true,false);
                if(l||r){hold=false;return 47;}
            }
            const auto misses=s->misses();
            if(resumeLive)untilPause=unsigned(end*1000/rate);
            hold=false;
            if(resumeLive){
                // Pause again immediately after all submitted work. The
                // queued output covers the first 10 ms after the stall.
                for(int k=0;(untilPause||!waiting)&&k<4000;k++)std::this_thread::sleep_for(milliseconds(1));
                if(untilPause||!waiting){untilPause=0;hold=false;return 48;}
            }
            double energy=0;
            for(int k=0;k<rate/10;k++){
                float l,r;
                const bool bounce=!resumeLive||k>=rate/100;
                if(k==rate/100)hold=false;
                s->sample(l,r,110,true,bounce);
                if(l!=expected[2*k]||r!=expected[2*k+1]){hold=false;return 49;}
                energy+=l*l+r*r;++frames;
            }
            s->finishOfflineBlock();
            if(misses!=86||s->misses()!=misses||!(energy>.001)||
               s->status().find("overrun")==std::string::npos||!s->status().empty())return 50;
        }
    }
    std::cout<<"Partial interval recovery: "<<frames<<" exact stereo frames across live and bounce"<<std::endl;
    return 0;
}
// Load on the control thread. No host audio is submitted until this call
// returns. Exercise a superseding recall while the worker is unavailable.
static int loadProject(const char* path){
    using namespace std::chrono;
    auto s=std::make_unique<rack::Stream>(path);
    s->prepare(48000,127);
    const auto patch=s->patch();
    const auto at=patch.find("\"hardware\"");
    if(at==std::string::npos)return 51;
    auto imprint=patch;
    imprint.replace(at,10,"\"imprint\"");
    hold=true;s->snapshot();
    for(int n=0;!waiting&&n<4000;n++)std::this_thread::sleep_for(milliseconds(1));
    if(!waiting){hold=false;return 52;}
    std::atomic<bool> returned{false};
    const auto version=s->version();
    std::thread first([&]{s->apply(imprint,imprint,true,{},true);returned=true;});
    for(int n=0;s->patch()!=imprint&&n<2000;n++)std::this_thread::sleep_for(milliseconds(1));
    const bool submitted=s->patch()==imprint&&!returned;
    s->apply(patch,patch,true);
    for(int n=0;!returned&&n<2000;n++)std::this_thread::sleep_for(milliseconds(1));
    const bool superseded=returned&&s->version()==version;
    hold=false;first.join();
    if(!submitted||!superseded)return 53;
    for(int n=0;s->version()==version&&n<4000;n++)std::this_thread::sleep_for(milliseconds(1));
    s->apply(imprint,imprint,true,{},true);
    if(s->version()!=version+2||s->patch()!=imprint||!s->status().empty())return 54;
    std::cout<<"Project restore before playback: superseded recall released and latest patch ready"<<std::endl;
    return 0;
}
// Pin the reader to an earlier buffer. Several transport restarts may
// finish before it wakes. Only the final timeline should be audible.
static int largeBlock(const char* path){
    using namespace std::chrono;
    constexpr int block=8192;
    int frames=0;
    auto s=std::make_unique<rack::Stream>(path);
    for(int rate:{44100,48000,96000}){
        const int delay=s->prepare(rate,block);
        afterEdits=true;s->snapshot();
        for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(milliseconds(1));
        if(!waiting){afterEdits=false;return 55;}
        for(int pass=0;pass<12;++pass){
            for(int k=0;k<block;++k){
                if(k==240)s->event(144,67,108);
                float l,r;s->sample(l,r,110,true,false);
            }
            s->reset();
        }
        bool silent=true;
        for(int k=0;k<block;++k){
            float l,r;
            if(k==5000)s->event(144,52,115);
            s->sample(l,r,110,true,false);
            if(l||r)silent=false;
        }
        afterEdits=false;
        if(!silent||s->misses()||delay<block+int(std::ceil(rate*.016))||delay>=rate*.256)return 56;
        auto ref=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
        if(delay!=ref->prepare(rate,block))return 57;
        double energy=0;
        for(int k=0;k<delay+block;++k){
            if(k==5000)ref->event(144,52,115);
            float a,b,l,r;
            ref->sample(a,b,110,true,true);
            if(k<block)continue;
            s->sample(l,r,110,true,true);
            if(l!=a||r!=b)return 58;
            if(k>=delay){energy+=l*l+r*r;++frames;}
        }
        s->finishOfflineBlock();
        if(!s->status().empty()||!ref->status().empty()||energy<.001)return 59;
    }
    std::cout<<"Large host blocks after repeated resets: "<<frames<<" exact stereo frames after first callback"<<std::endl;
    return 0;
}
// A project recall after reset supersedes edits from a discarded timeline.
static int discardedEdits(const char* path){
    using namespace std::chrono;
    auto s=std::make_unique<rack::Stream>(path);
    const auto p=s->patch();
    auto imprint=p;
    auto pos=imprint.find("\"hardware\"");
    if(pos==std::string::npos)return 61;
    imprint.replace(pos,10,"\"imprint\"");
    s->prepare(48000,8192);
    hold=true;s->snapshot();
    for(int i=0;!waiting&&i<4000;i++)std::this_thread::sleep_for(milliseconds(1));
    if(!waiting){hold=false;return 62;}
    for(int i=0;i<129;i++){
        s->apply(p,p,false,p);
        for(int k=0;k<48;k++){float l,r;s->sample(l,r,110,true,false);}
    }
    if(s->misses()||!s->status().empty()){hold=false;return 63;}
    s->reset();
    s->apply(imprint,imprint,true);
    const bool staged=s->patch()==imprint&&s->status().empty();
    hold=false;
    for(int k=0;k<9600;k++){float l,r;s->sample(l,r,110,true,true);}
    s->finishOfflineBlock();
    if(!staged||s->patch()!=imprint||!s->version()||!s->status().empty())return 64;
    std::cout<<"Recall after reset: discarded 129 pending edits, new project restored"<<std::endl;
    return 0;
}
// After playback, a main-thread host may restart immediately after
// prepare. Hold the worker across setup to check that the old graph
// clears first. A transport reset must still return with the gate closed.
static int playbackSetup(const char* path){
    using namespace std::chrono;
    auto s=std::make_unique<rack::Stream>(path);
    const auto latency=s->prepare(48000,128,true);
    std::vector<float> reference;
    for(int pass=0;pass<3;pass++){
        if(pass){
            hold=true;s->snapshot();
            for(int i=0;!waiting&&i<4000;++i)std::this_thread::sleep_for(milliseconds(1));
            if(!waiting){hold=false;return 65;}
            s->reset();
            if(s->prepare(48000,128)!=latency){hold=false;return 66;}
            std::thread release([]{
                std::this_thread::sleep_for(milliseconds(30));
                hold=false;
            });
            const auto current=s->prepare(48000,128,true);
            const bool premature=hold.load();
            release.join();
            if(premature||current!=latency)return 67;
        }
        double energy=0;
        for(int i=0;i<7200;i++){
            if(!i)s->event(144,52,113);
            float l,r;s->sample(l,r,110,true,true);
            if(!pass){reference.push_back(l);reference.push_back(r);}
            else if(l!=reference[2*i]||r!=reference[2*i+1])return 68;
            energy+=l*l+r*r;
        }
        s->finishOfflineBlock();
        if(!(energy>0)||s->misses()||!s->status().empty())return 69;
    }
    std::cout<<"Main-thread setup after playback: two restarts, 14400 stereo frames matched"<<std::endl;
    return 0;
}
// A new preset starts without note history. Exercise a partial host step,
// a note folded forward during overflow, and an unsent emergency release.
static int midiRecall(const char* path){
    auto s=std::make_unique<rack::Stream>(path);
    const auto on=s->patch();
    auto off=on;
    const auto midi=off.find("\"midi\":\"auto\"");
    if(midi==std::string::npos)return 70;
    off.replace(midi,13,"\"midi\":\"off\"");
    std::vector<float> reference;
    for(int pass=0;pass<8;++pass){
        const bool overflow=pass>=3&&pass<6;
        const bool release=pass>=6;
        const bool fresh=pass==2||pass==5;
        const int delay=s->prepare(48000,192,true);
        s->apply(off,off,true,{},true);
        if(!s->status().empty())return 71;
        if(overflow){
            hold=true;s->snapshot();
            for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            if(!waiting){hold=false;return 72;}
        }
        const int end=overflow?delay+(int(rack::Requests::capacity)+44)*48:127;
        for(int i=0;i<end;++i){
            if(pass==3&&i==240)s->event(144,52,115);
            if(i==end-2){
                if(pass==1||pass==4)s->event(144,52,115);
                if(pass==7)s->event(176,64,127);
                if(fresh)for(int j=0;j<65;++j)s->event(144,j,115);
            }
            float l,r;s->sample(l,r,110,false,!overflow);
        }
        if(!overflow)s->finishOfflineBlock();
        const auto prior=s->version();
        if(bool(s->misses())!=overflow){hold=false;return 73;}
        s->status();
        s->apply(on,on,true);
        hold=false;
        for(int k=0;s->version()==prior&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
        if(s->version()==prior)return 74;
        double energy=0;
        for(int i=0;i<delay+(release?67200:4800);++i){
            if(i==0&&(fresh||release))s->event(144,52,115);
            if(i==2400&&release)s->event(128,52,0);
            float l,r;s->sample(l,r,110,false,true);
            if(i>=delay)energy+=l*l+r*r;
            // A pedal engaged in the old patch cannot hold a new note.
            if(pass==6){reference.push_back(l);reference.push_back(r);}
            if(pass==7&&(l!=reference[2*i]||r!=reference[2*i+1]))return 84;
            if(release&&i>=delay+64800&&(l||r))return 85;
        }
        s->finishOfflineBlock();
        // Saturation leaves exactly one latency line of unsent live requests.
        if(s->misses()!=(overflow?unsigned(delay/48):0u))return 83;
        if(overflow)s->status();
        if(((fresh||release)?!(energy>.0001):energy!=0)||!s->status().empty())return 75+pass;
    }
    std::cout<<"MIDI recall: partial steps, overflow and pedal history isolated, new attacks preserved"<<std::endl;
    return 0;
}
// A 12 ms burst fits inside the processing lead. Unplug the starter rack
// so Listen must reveal the resonator excited at the start of playback.
static int briefBacklog(const char* path){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path);
    auto first=s->patch();
    const auto edges=first.find("\"edges\":[");
    if(edges==std::string::npos)return 90;
    const auto end=first.find(']',edges);
    if(end==std::string::npos)return 90;
    first.erase(edges+9,end-edges-9);
    auto second=first;
    const auto at=second.find("\"listen\":\"n3\"");
    if(at==std::string::npos)return 90;
    second[at+11]='2';
    constexpr int ticks=12;
    std::vector<float> ref;
    for(int pass=0;pass<2;++pass){
        const int delay=s->prepare(48000,192,true);
        hold=true;s->snapshot();
        for(int j=0;!waiting&&j<4000;++j)std::this_thread::sleep_for(1ms);
        if(!waiting){hold=false;return 91;}
        s->apply(first,first,true);
        float l,r;
        for(int k=0;k<ticks*48;++k)s->sample(l,r,110,true,!pass);
        s->apply(second,second,false);
        // Drain exactly the live prefix before queuing any bounce requests.
        untilPause=ticks;hold=false;
        for(int j=0;(untilPause||!waiting)&&j<4000;++j)std::this_thread::sleep_for(1ms);
        if(untilPause||!waiting){untilPause=0;hold=false;return 92;}
        hold=false;
        double energy=0;
        for(int k=0;k<delay+2400;++k){
            s->sample(l,r,110,true,true);
            if(!pass){ref.push_back(l);ref.push_back(r);}
            else if(l!=ref[2*k]||r!=ref[2*k+1])return 93;
            if(k>=delay)energy+=l*l+r*r;
        }
        s->finishOfflineBlock();
        if(!(energy>.001)||s->misses()||!s->status().empty())return 94;
    }
    std::cout<<"Listen after a 12 ms backlog: 2400 stereo frames matched after the switch"<<std::endl;
    return 0;
}
int main(int argc,char** argv){
 if(argc<2)return 2;
 if(int e=briefBacklog(argv[1]))return e;
 if(int e=midiRecall(argv[1]))return e;
 if(int e=playbackSetup(argv[1]))return e;
 if(int e=discardedEdits(argv[1]))return e;
 if(int e=largeBlock(argv[1]))return e;
 if(int e=loadProject(argv[1]))return e;
 if(int e=partialInterval(argv[1]))return e;
 if(int e=strikeDuringEdits(argv[1]))return e;
 if(int e=interruption(argv[1],false,1))return e;
 // A deep queue with one level or slightly growing window still has
 // enough space to recover without dropping the history of a held note.
 for(int burst:{64,65})
    if(int e=interruption(argv[1],false,1,386,burst))return e;
 // At 48 kHz the first 65 missed steps expire ticks 0 through 63.
 // Drain them, then expire 64 through 127 and 128 through 191.
 // The recovery windows must end even when a new delay arrives before
 // the worker can request its first on-time step.
 if(int e=interruption(argv[1],false,2,65,64))return e;
 if(int e=sustainedPlayback(argv[1]))return e;
 if(int e=noteAfterOverflow(argv[1]))return e;
 if(int e=strikeAfterPrepare(argv[1]))return e;
 if(int e=interruption(argv[1],false))return e;
 // The queued history includes the processing lead. Preserve every
 // subsequent sample even when that history exceeds 256 intervals.
 for(int pause:{224,300})
    if(int e=interruption(argv[1],false,0,pause))return e;
 if(int e=interruption(argv[1],true))return e;
 // Replay a transient miss followed by a sustained stall. A drop
 // decision may never consume a future or offline request.
 rack::Recovery sustained;
 if(sustained.skip(0,20,60,false)||sustained.skip(64,85,61,false)||
    !sustained.skip(128,150,62,false)||sustained.skip(151,150,220,false))return 37;
 rack::Recovery recovery;
 for(int t=0;t<136;t+=8)if(recovery.skip(t,135,204-t,false))return 8;
 if(recovery.skip(136,135,230,false))return 9;
 for(int t=137;t<=281;t+=8){
    if(recovery.skip(t,t+60,180,false)!=(t>=265))return 10;
 }
 constexpr auto slots=rack::Requests::capacity;
 rack::Recovery rising;
 // At 31 more intervals per window the next window reaches the reserve.
 if(rising.skip(0,300,slots-98,false)||!rising.skip(64,395,slots-67,false)||
    rising.skip(396,395,slots-1,false))return 60;
 if(recovery.skip(282,281,slots-1,false)||recovery.skip(283,340,slots-37,false)||
    !recovery.skip(284,340,slots-36,false)||!recovery.skip(340,340,0,false)||
    recovery.skip(341,340,slots-1,false)||recovery.skip(342,900,slots-1,true))return 11;
 auto s=std::make_unique<rack::Stream>(argv[1]);
 auto p=s->patch();if(p.empty()){std::cerr<<s->status()<<"\n";return 3;}
 int i=0;
 for(int rate:{44100,48000,96000}){
    int latency=s->prepare(rate,127);
    std::vector<float> comparison;
    for(int j=0;j<2;j++){
       s->reset();s->apply(p,p,true);
       double energy=0;
       for(int k=0;k<rate*2;k++){
          float l=0,r=0;
          if(k==rate/2)s->event(144,52,124);
          if(k==rate)s->event(128,52,0);
          if(j&&k%(rate/20)==0)s->snapshot();
          s->sample(l,r,115,true,true);
          if(!std::isfinite(l+r)||(k<latency&&(l||r)))return 4;
          if(j==0){comparison.push_back(l);comparison.push_back(r);}
          else if(l!=comparison[k*2]||r!=comparison[k*2+1])i++;
          energy+=l*l+r*r;
       }
       if(energy<.001){std::cerr<<s->status()<<" missing audio\n";return 6;}
       std::cout<<rate<<"Hz, "<<latency<<" samples latency, energy "<<energy<<", "<<i<<" differences, "<<s->status()<<"\n";
    }
 }
 return i?5:0;
}
