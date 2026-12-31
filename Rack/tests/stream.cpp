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
// Arrange for the worker to publish before the UI thread resumes.
static std::atomic<bool> fastFrame{false},frameStarted{false},frameCompleted{false};
static void waitForFrame(){
    if(!fastFrame)return;
    for(int i=0;!frameCompleted&&i<4000;++i)std::this_thread::sleep_for(std::chrono::milliseconds(1));
    fastFrame=false;
}
static std::atomic<bool> pauseMeter{false},meterWaiting{false};
static std::atomic<bool> pauseAudio{false},audioWaiting{false};
static void countRender(const char* section,const std::atomic<bool>& exiting){
    if(pauseAudio&&std::strcmp(section,"audioSpan")==0){
        audioWaiting=true;
        while(pauseAudio&&!exiting)std::this_thread::sleep_for(std::chrono::microseconds(100));
        audioWaiting=false;
    }
    if(fastFrame&&std::strcmp(section,"display")==0)frameStarted=true;
    if(fastFrame&&frameStarted&&std::strcmp(section,"waitForInput")==0)frameCompleted=true;
    if(pauseMeter&&std::strcmp(section,"display")==0){
        meterWaiting=true;
        while(pauseMeter&&!exiting)std::this_thread::sleep_for(std::chrono::microseconds(100));
        meterWaiting=false;
    }
    if(remainingRenders&&std::strcmp(section,"audioSpan")==0&&--remainingRenders==0)hold=true;
}
static std::atomic<bool> stopIdle{false},idlePaused{false},holdIdle{false};
static void idleGate(const std::atomic<unsigned>& desired,unsigned active,const std::atomic<bool>& exiting){
    const bool untilReset=stopIdle.exchange(false);
    if(!untilReset&&!holdIdle)return;
    idlePaused=true;
    while((holdIdle||(untilReset&&active==desired.load()))&&!exiting)
        std::this_thread::sleep_for(std::chrono::microseconds(100));
    idlePaused=false;
}
#define RACK_IDLE_CHECK idleGate
#define RACK_TIME_SCOPE(section) countRender(#section,exiting)
#define RACK_WORKER_TEST workerGate
#define RACK_AFTER_EDITS afterGate
#define RACK_FRAME_REQUESTED waitForFrame
#include "Stream.h"
#undef RACK_FRAME_REQUESTED
#undef RACK_IDLE_CHECK
#undef RACK_TIME_SCOPE
#undef RACK_WORKER_TEST
#undef RACK_AFTER_EDITS
#include <iostream>
#include <vector>
// Pause the worker, never the host. This reproduces a specific queue
// depth independently of timer jitter or the number of available cores.
static int interruption(const char* path,bool overflow,int bursts=0,int pause=85,int burst=65,unsigned steps=64){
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
        // Advance by a known number of worker steps between interruptions.
        untilPause=steps;hold=false;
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
    for(int pass=0;pass<29;++pass){
        int delay=s->prepare(48000,192);
        if(pass){
            hold=true;s->snapshot();
            for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(std::chrono::milliseconds(1));
            if(!waiting){hold=false;return 31;}
            const int beyond=int(rack::Requests::capacity)+44;
            const int end=delay+beyond*48;
            for(int k=0;k<end;k++){
                if((pass==1&&k==240)||(pass==2&&k==end-96))s->event(144,52,115);
                // Fill a valid expired step. Its events must precede the
                // next attack, even when both steps use all 64 slots.
                if(pass>=5&&pass<=16&&k==240){
                    for(int j=0;j<63;++j)s->event(176,64,0);
                    if(pass>=7)s->event(144,52,115);
                    else s->event(176,120,0);
                }
                // Two valid expired intervals can share a single recovery.
                if(pass>=10&&pass<=16&&k==288){
                    const int events=pass==10?1:(pass==12?63:64);
                    for(int i=0;i<events;i++)s->event(176,64,0);
                }
                if(pass==15&&k==336)s->event(176,64,0);
                if(pass==16&&k==336)s->event(144,52,115);
                // The tail of a full host queue cannot be pushed at all.
                // A future interval still owns a fresh 64-event budget.
                if(pass>=17){
                    if(k==240&&(pass==24||pass==25||pass==27||pass==28))
                        s->event(144,52,115);
                    if(k==end-96&&(pass==20||pass==21||pass==26||pass==27)){
                        for(int j=0;j<63;++j)s->event(176,64,0);
                        s->event(144,52,115);
                    }
                    if(k==end-48){
                        if(pass==18)s->event(144,52,115);
                        else{
                            for(int j=0;j<63;++j)s->event(176,64,0);
                            if(pass==19||pass==22||pass==27)s->event(144,52,115);
                            else if(pass==28)s->event(176,120,0);
                            else s->event(176,64,0);
                            if(pass==23)s->event(176,64,0);
                        }
                    }
                }
                // A real MIDI overflow still requires the emergency release.
                if(pass==4&&k==end-96)for(int i=0;i<65;i++)s->event(144,52,115);
                float l,r;s->sample(l,r,110,false,false);
            }
            hold=false;
            if(s->misses()<=unsigned(beyond))return 32;
        }
        const bool silent=pass==4||pass==8||pass==9||pass==13||pass==15||pass==21||pass==22||pass==25;
        double energy=0;
        for(int k=0;k<delay+4800;k++){
            if(!k){
                if(pass==6||pass==7||pass==9)
                    for(int j=0;j<63;++j)s->event(176,64,0);
                if(!pass||pass==3||pass==5||pass==6)s->event(144,52,115);
                if(pass==7)s->event(176,64,0);
                if(pass==8)for(int j=0;j<65;++j)s->event(144,52,115);
                if(pass==9||pass==13)s->event(176,120,0);
                if(pass==12)s->event(176,64,0);
                if(pass==14)s->event(144,52,115);
                if(pass==17||pass==20||pass==23)s->event(144,52,115);
                if(pass==21)s->event(176,64,0);
                if(pass==18||pass==19||pass==22||pass==24||pass==25||pass==28){
                    for(int j=0;j<63;++j)s->event(176,64,0);
                    if(pass==24||pass==28)s->event(144,52,115);
                    else if(pass==25)s->event(176,120,0);
                    else s->event(176,64,0);
                    if(pass==22)s->event(144,52,115);
                }
            }
            float l,r;s->sample(l,r,110,false,true);
            if(k<delay)continue;
            if(!pass){reference.push_back(l);reference.push_back(r);}
            else if(!silent&&(l!=reference[2*(k-delay)]||r!=reference[2*(k-delay)+1]))return 33;
            energy+=l*l+r*r;
        }
        s->finishOfflineBlock();
        if(silent?energy!=0:!(energy>.0001))return 34;
        auto status=s->status();
        if(pass?status.find("overrun")==std::string::npos:!status.empty())return 35;
    }
    std::cout<<"MIDI before, during and after overflow: 96000 stereo frames matched, panic verified"<<std::endl;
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
// A transport reset retires all scheduled sounds but retains their patch.
static int firstStrike(const char* path){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path);
    auto p=s->patch();
    if(p.empty()||p.back()!='}')return 99;
    auto pos=p.find("\"hardware\"");
    if(pos==std::string::npos)return 100;
    const auto old=p;
    p.replace(pos,10,"\"imprint\"");
    auto hit=p.substr(0,p.size()-1)+",\"actions\":[{\"strike\":\"n2\"}]}";
    std::vector<float> ref;

    const auto amount=p.find("\"volume\":");
    if(amount==std::string::npos)return 104;
    const auto suffix=p.substr(p.find_first_of(",}",amount+9)),prefix=p.substr(0,amount+9);
    const auto tick=[](int i){return std::to_string((i+1)/140.);};
    auto invalid=p;
    const auto bad=invalid.find("\"listen\":\"n3\"");
    if(bad==std::string::npos)return 106;
    invalid[bad+11]='9';
    // Compare with a clean Strike. Exercise repeated edits, a pending
    // recall, old strikes, distinct edits, level changes after a recall
    // and an invalid change following a valid Hardware page.
    // Run the rejected edit last. Its diagnostic persists until a valid edit.
    for(int pass:{0,1,2,3,4,5,7,8,9,6}){
        s->prepare(48000,8192,true);
        hold=true;s->snapshot();
        for(int i=0;!waiting&&i<4000;i++)std::this_thread::sleep_for(1ms);
        if(!waiting){hold=false;return 101;}
        auto version=s->version();
        if(pass){
            for(int i=0;i<129;i++){
                if(i==0&&(pass==2||pass==5))s->apply(p,p,true);
                else if(pass==3)s->apply(hit,p,false);
                else if(pass==4||pass>=7){
                    // A full queue of distinct, non-coalescible edits.
                    const auto other=i==128?p:prefix+tick(i)+suffix;
                    s->apply(other,other,false);
                }else if(pass==5){
                    const auto altered=i==128?p:prefix+tick(i)+suffix;
                    s->apply(altered,altered,false,p);
                }else if(pass==6){
                    if(i==0)s->apply(old,old,false,old);
                    else s->apply(invalid,invalid,false,invalid);
                }else s->apply(p,p,false,p);
                for(int k=0;k<48;k++){float l,r;s->sample(l,r,110,false,false);}
            }
        }
        if(s->misses()||!s->status().empty()){hold=false;return 102;}
        s->reset();
        // Change Strike targets after reset, keeping the saved settings.
        const int retries=pass==8?1:pass>=7?160:0;
        for(int retry=0;retry<retries;++retry){
            auto gesture=hit;
            if(pass!=7&&retry%2==0)gesture[gesture.rfind("n2")+1]='1';
            s->apply(gesture,p,false);
            for(int k=0;k<48;k++){float l,r;s->sample(l,r,110,false,false);}
            s->reset();
        }
        if(pass==6)s->apply(invalid,invalid,false);
        else s->apply(hit,p,false);
        const auto staged=s->status();
        hold=false;
        double energy=0;int diff=0;
        for(int i=0;i<16384;i++){
            float l,r;s->sample(l,r,110,false,true);
            if(pass==0){ref.push_back(l);ref.push_back(r);}
            else if(pass==6?(l!=0||r!=0):(l!=ref[i*2]||r!=ref[i*2+1]))++diff;
            energy+=double(l)*l+double(r)*r;
        }
        s->finishOfflineBlock();
        const auto status=s->status();
        const bool patch=s->patch()==(pass==6?old:p);
        if(pass==6){
            if(!staged.empty()||status.empty()||energy!=0||diff||!patch||s->version()-version!=2u)return 105;
            continue;
        }
        if(!staged.empty()||!status.empty()||!(energy>.0001)||diff||!patch||s->version()-version!=((pass==2||pass==5)?1u:0u))return 103;
    }
    std::cout<<"First Strike after reset: 131072 stereo frames matched, recall and rollback verified"<<std::endl;
    return 0;
}
// An invalid edit can finish after another edit has been accepted.
// A host snapshot between the two must keep the latest saved settings.
static int pendingPreview(const char* path){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path);
    auto invalid=s->patch(),latest=invalid;
    auto bad=invalid.find("\"listen\":\"n3\""),pos=latest.find("\"hardware\"");
    if(bad==std::string::npos||pos==std::string::npos)return 107;
    invalid[bad+11]='9';latest.replace(pos,10,"\"imprint\"");
    s->prepare(48000,192,true);
    hold=true;s->snapshot();
    for(int i=0;!waiting&&i<4000;i++)std::this_thread::sleep_for(1ms);
    if(!waiting){hold=false;return 108;}
    s->apply(invalid,invalid,false);
    for(int k=0;k<48;++k){float l,r;s->sample(l,r,110,false,true);}
    s->apply(latest,latest,false);
    for(int k=0;k<48;++k){float l,r;s->sample(l,r,110,false,true);}
    untilPause=1;hold=false;
    for(int i=0;(untilPause||!waiting)&&i<4000;i++)std::this_thread::sleep_for(1ms);
    if(untilPause||!waiting){untilPause=0;hold=false;return 109;}
    const bool staged=s->patch()==latest&&!s->status().empty();
    hold=false;
    s->finishOfflineBlock();
    if(!staged||s->patch()!=latest||!s->status().empty()||s->misses())return 110;
    std::cout<<"Pending edit preserved across earlier invalid settings"<<std::endl;
    return 0;
}
// Hold the worker before a display read or after an edit. The next UI
// poll must not race a fresh frame and hide a stale unread packet.
static int meterHistory(const char* path,bool fast=false){
    using namespace std::chrono_literals;
    enum Case { page, restart, duringFrame, restore };
    unsigned stale=0;
    for(auto mode:{page,restart,duringFrame,restore}){
        if(fast&&mode!=page)continue;
        auto s=std::make_unique<rack::Stream>(path);
        s->prepare(48000,192,true);
        auto old=s->patch(),imprint=old;
        auto at=imprint.find("\"hardware\"");
        if(at==std::string::npos)return 111;
        imprint.replace(at,10,"\"imprint\"");
        auto enqueue=[&](bool play){
            for(int n=0;n<48;++n){float l,r;s->sample(l,r,110,play,true);}
        };
        auto step=[&](bool play){enqueue(play);s->finishOfflineBlock();};
        auto readCached=[&](std::string& packet){
            afterEdits=true;
            enqueue(false);
            for(int i=0;!waiting&&i<4000;i++)std::this_thread::sleep_for(1ms);
            const bool paused=waiting.load();
            if(paused)packet=s->snapshot();
            afterEdits=false;
            s->finishOfflineBlock();
            return paused;
        };
        step(true);
        pauseMeter=mode==duringFrame;
        if(fast){
            frameStarted=frameCompleted=false;
            fastFrame=true;
        }
        const auto firstPacket=s->snapshot();
        if(fast&&!frameCompleted)return 153;
        if(mode==duringFrame){
            for(int i=0;!meterWaiting&&i<4000;i++)std::this_thread::sleep_for(1ms);
            if(!meterWaiting){pauseMeter=false;return 112;}
            s->reset();
            pauseMeter=false;
        }else{
            // Delivery precedes meter capture, so wait for another interval.
            step(true);step(true);
            if(mode==restart)s->reset();
            if(mode==page)s->apply(imprint,imprint,false);
            if(mode==restore){
                const auto revision=s->version();
                s->apply(imprint,imprint,true,{},true);
                if(s->version()!=revision+1||s->patch()!=imprint)return 113;
                // Same keys, same transport generation. The preceding page
                // can still submit a real edit after the project is loaded.
                s->apply(old,old,false);
            }
        }
        step(false);
        if(s->patch()!=(mode==page?imprint:old))return 114;
        std::string cached,fresh;
        if(!readCached(cached))return 115;
        if(mode==page){
            if(cached.find("\"transport\":true")==std::string::npos||
               cached.find("\"playing\":true")==std::string::npos){
                std::cerr<<"Page meter: first="<<firstPacket.size()<<" next="<<cached.size()
                         <<" version="<<s->version()<<" status="<<s->status()<<std::endl;
                return 116;
            }
        }else if(!cached.empty())stale|=1u<<(mode-1);
        step(false);
        if(!readCached(fresh)||fresh.find("\"transport\":false")==std::string::npos||
           s->misses()||!s->status().empty())return 117;
    }
    if(stale){
        std::cerr<<"Stale meter: reset="<<bool(stale&1)<<", in flight="<<bool(stale&2)
                 <<", recall="<<bool(stale&4)<<std::endl;
        return 118;
    }
    if(fast){std::cout<<"Fast meter publication survives the next page switch"<<std::endl;return 0;}
    std::cout<<"Meter history: reset, in-flight reset, recall, page edits and fresh frames verified"<<std::endl;
    return 0;
}
// A helper finishes restoring the project before the message thread
// prepares playback. Pin the idle worker after it checked for edits and
// stop it at the next meter, so a premature acknowledgement cannot heal.
static int helperProject(const char* path){
    using namespace std::chrono_literals;
    stopIdle=true;
    auto s=std::make_unique<rack::Stream>(path);
    for(int i=0;!idlePaused&&i<4000;i++)std::this_thread::sleep_for(1ms);
    if(!idlePaused){stopIdle=false;return 119;}
    auto state=s->patch();
    auto page=state.find("\"hardware\"");
    if(page==std::string::npos)return 120;
    state.replace(page,10,"\"imprint\"");
    pauseMeter=true;s->snapshot();
    std::thread helper([&]{s->apply(state,state,true);});
    helper.join();
    const auto latency=s->prepare(48000,48,true);
    const auto revision=s->version();
    pauseMeter=false;
    if(revision!=1||s->patch()!=state||s->misses()||!s->status().empty())return 121;
    std::cout<<"Project loaded by helper before prepare: ready at "<<latency<<" samples latency"<<std::endl;
    return 0;
}
// The backlog at the window boundaries grew from 13 to 34 to 42 ms.
// Inside those windows it peaked at 78 and 57 ms. Replaying the two
// bursts must not erase the history of the next playable interval.
static int fallingPeaks(){
    auto replay=[](rack::Recovery& r,int second,unsigned reserve){
        const int at=std::min(111,170-second);
        return r.skip(0,12,42+reserve,false)||r.skip(2,79,106+reserve,false)||
               r.skip(64,97,63+reserve,false)||r.skip(at,at-1+second,28+second+reserve,false)||
               r.skip(128,169,71+reserve,false);
    };
    rack::Recovery recovering;
    if(replay(recovering,57,0))return 122;
    for(int t=129;t<=170;++t)
        if(recovering.skip(t,169,199-t,false))return 123;
    // No extension if peaks stay high, the decline is too small, or
    // space for the next window is unavailable. Never extend twice.
    rack::Recovery flat,small,near,prolonged;
    if(!replay(flat,78,0)||!replay(small,50,0)||
       !replay(near,57,rack::Requests::capacity-36-64-71))return 124;
    if(replay(prolonged,57,0)||prolonged.skip(184,231,77,false)||
       !prolonged.skip(192,233,71,false)||prolonged.skip(234,233,29,false))return 125;
    std::cout<<"Falling peaks: history, sustained load and queue reserve verified"<<std::endl;
    return 0;
}
struct MeterStop {
    int first;
    unsigned target,misses;
};
// Hold only the meter after audio has been allowed to resume. No wall-clock
// scheduling assumptions. Miss one sample in tick 84, then check its
// remaining 47 samples and the seven intervals after it. A large host
// block with no missed deadline must still publish at the ordinary age.
static int framePriority(const char* path,bool late,int rate=48000,int tick=84,MeterStop stop={},bool during=false){
    using namespace std::chrono_literals;
    constexpr unsigned period=84,span=rack::Ensemble::span;
    const int block=during?1024:(late?192:8192);
    auto open=[&]{return std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);};
    auto s=open();
    const int delay=s->prepare(rate,block,true);
    // By default stop just beyond the last tap of the preceding interval.
    // Keep the next meter pending while the worker catches up.
    const auto host=[rate](int n){return (n*rate+47999)/48000;};
    const unsigned target=stop.first?stop.target:(late?std::min(period+span,unsigned(tick)+span+1):period);
    const int first=stop.first?stop.first:(rate==48000?tick*48+1:host(tick*48+1)+1);
    const int start=late?delay+first:(during?delay+83*48:block);
    const int n=late?(rate==48000?int(target*48):host(target*48-2))-first:int(span*48-1);
    auto feed=[&](int k,bool offline){
        if(k==240)s->event(144,52,115);
        float l,r;s->sample(l,r,110,true,offline);
        return std::pair<float,float>{l,r};
    };
    std::vector<std::pair<float,float>> reference;
    if(late){
        for(int k=0;k<start+n;k++){
            auto v=feed(k,true);
            if(k>=start)reference.push_back(v);
        }
        s->finishOfflineBlock();
        if(s->misses()||!s->status().empty())return 131;
        s.reset();s=open();
        if(s->prepare(rate,block,true)!=delay)return 132;
    }
    int cursor=0;
    if(during){
        // At 48 kHz, finish 83 intervals, then hold the next render
        // after its deadline check. Advance the host during that render.
        for(;cursor<83*48;cursor++)feed(cursor,false);
        s->finishOfflineBlock();
        pauseAudio=true;
        for(;cursor<84*48;cursor++)feed(cursor,false);
        for(int k=0;k<4000&&!audioWaiting;k++)std::this_thread::sleep_for(1ms);
        if(!audioWaiting){pauseAudio=false;return 133;}
    }else{
        hold=true;s->snapshot();
        for(int k=0;k<4000&&!waiting;k++)std::this_thread::sleep_for(1ms);
        if(!waiting){hold=false;return 133;}
    }
    s->snapshot();
    for(;cursor<start;cursor++)feed(cursor,false);
    pauseMeter=true;remainingRenders=period+span+1-(during?83:0);hold=false;pauseAudio=false;
    for(int k=0;k<4000&&!meterWaiting;k++)std::this_thread::sleep_for(1ms);
    const unsigned at=period+span+1-remainingRenders;
    const bool paused=meterWaiting;
    unsigned mismatch=0,nonzero=0;
    const unsigned before=s->misses();
    if(late)for(int k=0;k<n;k++){
        auto v=feed(start+k,false);
        mismatch+=v!=reference[k];
        nonzero+=reference[k].first!=0||reference[k].second!=0;
    }
    const unsigned after=s->misses();
    remainingRenders=0;pauseMeter=false;hold=false;
    if(!paused)return 134;
    for(int k=0;k<48;k++)feed(start+n+k,true);
    s->finishOfflineBlock();
    const auto frame=s->snapshot();
    const bool fresh=frame.find("\"transport\":true")!=std::string::npos;
    if(!fresh||after!=before||mismatch||at!=target){
        std::cerr<<"Meter at "<<at<<", additional misses "<<after-before
                 <<", differing samples "<<mismatch<<std::endl;
        return 135;
    }
    const unsigned expected=stop.first?stop.misses:(late?(during?2u:unsigned(tick+1)):0);
    if(before!=expected||(late&&!nonzero))return 136;
    std::cout<<"Live meter verified after "<<at<<" intervals at "<<rate<<" Hz"<<std::endl;
    return 0;
}
// Reject an invalid editor change during a held note without clearing
// its envelope, feedback, release tail or saved settings.
static int rejectedEdit(const char* path){
    auto s=std::make_unique<rack::Stream>(path);
    const auto p=s->patch();
    auto invalid=p;
    const auto bad=invalid.find("\"listen\":\"n");
    if(bad==std::string::npos)return 137;
    invalid[bad+11]='9';
    std::vector<float> ref;
    for(int pass=0;pass<2;pass++){
        const int delay=s->prepare(48000,128,true);
        s->apply(p,p,true,{},true);
        if(!s->status().empty())return 138;
        const auto saved=s->patch();
        unsigned start=s->version();
        int mismatch=0,active=0;
        for(int i=0;i<24000+delay;i++){
            if(i==288)s->event(144,52,115);
            if(i==17280)s->event(128,52,0);
            if(i==6000&&pass)s->apply(invalid,invalid,false);
            float l,r;s->sample(l,r,110,false,true);
            if(i>=delay+6000&&i<delay+17280)active+=l||r;
            if(!pass){ref.push_back(l);ref.push_back(r);}
            else if(l!=ref[2*i]||r!=ref[2*i+1])++mismatch;
        }
        s->finishOfflineBlock();
        const auto error=s->status();
        if(!active||s->misses()||s->patch()!=saved||error.empty()==bool(pass)||
           s->version()!=start+pass||mismatch)return 139;
    }
    std::cout<<"Rejected edit: note and release preserved for 24000 frames"<<std::endl;
    return 0;
}
// A page change followed by Strike may arrive before another audio
// interval is published, with every ordinary edit slot already occupied.
static int pageStrike(const char* path){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path);
    const auto hardware=s->patch();
    const auto page=hardware.find("\"hardware\""),zoom=hardware.find("\"zoom\":");
    if(page==std::string::npos||zoom==std::string::npos||hardware.back()!='}')return 140;
    const auto prefix=hardware.substr(0,zoom+7),suffix=hardware.substr(hardware.find_first_of(",}",zoom+7));
    auto p=hardware;
    p.replace(page,10,"\"imprint\"");
    const auto strike=[](const std::string& state,const std::string& actions){
        return state.substr(0,state.size()-1)+",\"actions\":["+actions+"]}";
    };
    const std::string one="{\"strike\":\"n1\"}",two="{\"strike\":\"n2\"}";
    const auto hit=strike(p,two),pair=strike(p,one+","+two);
    std::vector<float> ref[2];
    enum Trial{single,multi,first,both,changed,elapsed,again,stale,afterRecall};
    for(auto trial:{single,multi,first,both,changed,elapsed,again,stale,afterRecall}){
        s->prepare(48000,8192,true);
        hold=true;s->snapshot();
        for(int i=0;!waiting&&i<4000;i++)std::this_thread::sleep_for(1ms);
        if(!waiting){hold=false;return 141;}
        const auto version=s->version();
        const bool reference=trial==single||trial==multi;
        const bool multiple=trial==multi||trial==both;
        const bool rejected=trial==changed||trial==elapsed||trial==again||trial==afterRecall;
        const bool silent=trial==stale||(rejected&&trial!=again);
        if(!reference){
            // Zoom remains in the editor's comparison key. Distinct
            // values cannot collapse when this generation is retired.
            for(int i=0;i<(trial==afterRecall?128:129);i++){
                const auto other=i==128?hardware:prefix+std::to_string(1.+(i+1)*.001)+suffix;
                s->apply(other,other,false,other);
                for(int k=0;k<48;k++){float l,r;s->sample(l,r,110,false,false);}
            }
        }
        if(trial==afterRecall)s->apply(p,p,true);
        else{s->reset();s->apply(p,p,false,p);}
        if(s->misses()||!s->status().empty()||s->patch()!=p){hold=false;return 142;}
        if(trial==elapsed)for(int k=0;k<48;k++){float l,r;s->sample(l,r,110,false,false);}
        if(trial==changed)s->apply(strike(hardware,two),hardware,false);
        else s->apply(multiple?pair:hit,p,false);
        if(trial==again){
            if(!s->status().empty()||s->version()!=version){hold=false;return 143;}
            s->apply(strike(p,one),p,false);
        }
        if(trial==stale)s->reset();
        const auto staged=s->status();
        if((rejected?staged.find("queue full")==std::string::npos:!staged.empty())||
           s->patch()!=p||s->version()!=version+rejected){hold=false;return 144;}
        hold=false;
        double energy=0;int diff=0;
        auto& pcm=ref[multiple];
        for(int i=0;i<16384;i++){
            float l,r;s->sample(l,r,110,false,true);
            if(reference){pcm.push_back(l);pcm.push_back(r);}
            else if(silent?(l!=0||r!=0):(l!=pcm[2*i]||r!=pcm[2*i+1]))++diff;
            energy+=double(l)*l+double(r)*r;
        }
        s->finishOfflineBlock();
        if(diff||(!silent&&!(energy>.0001))||s->misses()||!s->status().empty()||
           s->patch()!=p||s->version()!=version+rejected+(trial==afterRecall))return 145;
    }
    std::cout<<"Page then Strike: audio, actions, boundaries and queue limits verified"<<std::endl;
    return 0;
}
// A brief underrun on the fully connected starter must not leave
// unmonitored sources suspended on a later change of Listen.
static int selectiveRecovery(const char* path){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path);
    const int delay=s->prepare(48000,192,true);
    auto map=s->patch();
    const auto pos=map.find("\"listen\":\"n3\"");
    if(pos==std::string::npos||delay%48)return 166;
    map[pos+11]='1';
    auto wait=[]{
        for(int j=0;j<4000&&(remainingRenders||!waiting);++j)std::this_thread::sleep_for(1ms);
        if(!remainingRenders&&waiting)return true;
        hold=false;remainingRenders=0;return false;
    };
    hold=true;s->snapshot();
    if(!wait())return 167;
    auto run=[&](int ticks){
        for(int k=0;k<ticks*48;++k){
            float l,r;s->sample(l,r,110,true,false);
        }
        remainingRenders=ticks;hold=false;return wait();
    };
    auto suspended=[&](){
        s->snapshot();
        if(!run(1))return -1;
        const auto frame=s->snapshot();
        if(frame.find("\"sleeping\":")==std::string::npos)return -2;
        return int(frame.find("\"sleeping\":true")!=std::string::npos);
    };
    for(int pass=0;pass<2;++pass){
        if(!run(delay/48+2))return 168;
        if(!pass)s->apply(map,map,false);
        const int first=suspended();
        if(first!=1)return 169;
        for(int j=0;j<8;++j)if(!run(4))return 170;
        if(!run(2))return 170;
        const int before=suspended(),after=suspended();
        std::cout<<"After burst "<<pass+1<<" early="<<first<<" 47="<<before<<" 48="<<after<<" misses="<<s->misses()<<std::endl;
        if(before!=1||after!=0||s->misses()!=unsigned((pass+1)*2))return 171;
    }
    hold=false;
    return 0;
}

static int listenAfterRecovery(const char* path){
    using namespace std::chrono_literals;
    std::vector<float> reference;
    for(int pass=0;pass<2;++pass){
        auto s=std::make_unique<rack::Stream>(path);
        const int delay=s->prepare(48000,192,true);
        const auto p=s->patch();
        auto map=p;
        const auto pos=map.find("\"listen\":\"n3\"");
        if(pos==std::string::npos||delay%48)return 161;
        map[pos+11]='1';
        auto wait=[]{
            for(int j=0;j<4000&&(remainingRenders||!waiting);++j)std::this_thread::sleep_for(1ms);
            if(!remainingRenders&&waiting)return true;
            hold=false;remainingRenders=0;return false;
        };
        hold=true;s->snapshot();
        if(!wait())return 162;
        unsigned frames=0,bad=0;
        double energy=0;
        auto run=[&](int ticks,bool record=false){
            for(int k=0;k<ticks*48;++k){
                float l,r;
                s->sample(l,r,110,true,false);
                if(!record)continue;
                if(!pass){reference.push_back(l);reference.push_back(r);}
                else if(l!=reference[2*frames]||r!=reference[2*frames+1])++bad;
                if(frames>=128*48+delay)energy+=l*l+r*r;
                ++frames;
            }
            remainingRenders=ticks;hold=false;return wait();
        };
        s->event(144,52,115);
        if(!run(delay/48+(pass?2:0))||(!pass&&!run(2)))return 163;
        // Empty the queue after each host callback, allowing ample
        // time to return to normal operation before editing the patch.
        for(int i=0;i<64;++i){
            if(i==16)s->apply(map,map,false);
            if(i==32)s->apply(p,p,false);
            if(!run(4,true))return 164;
        }
        hold=false;
        std::cout<<"Listen after recovery: "<<frames<<" stereo frames, "
                 <<s->misses()<<" initial misses, "<<bad<<" differences"<<std::endl;
        if(bad||s->misses()!=unsigned(pass*2)||!(energy>.0001))return 165;
    }
    return 0;
}
// A short bounce can end before the next 1 ms request. Its last
// accepted live interval must still be ready when playback resumes.
static int shortBounce(const char* path){
    using namespace std::chrono_literals;
    for(int rate:{48000,96000}){
        const int step=rate/1000;
        auto make=[&]{return std::make_unique<rack::Stream>(path);};
        auto s=make();
        const int delay=s->prepare(rate,192,true);
        if(delay%step)return 172;
        const int live=delay-step,stop=live+step*2/3,end=delay+step*10;
        auto page=s->patch();
        const auto at=page.find("\"hardware\"");
        if(at==std::string::npos)return 182;
        page.replace(at,10,"\"imprint\"");
        std::vector<float> ref;
        auto sample=[&](int k,bool offline){
            float l,r;
            if(k==0)s->event(144,52,115);
            if(k==4*step)s->apply(page,page,false,page);
            s->sample(l,r,110,true,offline);
            return std::pair<float,float>{l,r};
        };
        for(int k=0;k<end;++k){
            auto [l,r]=sample(k,true);
            ref.push_back(l);ref.push_back(r);
        }
        s->finishOfflineBlock();
        if(s->misses()||!s->status().empty())return 173;
        s.reset();s=make();
        if(s->prepare(rate,192,true)!=delay)return 174;
        hold=true;s->snapshot();
        for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(1ms);
        if(!waiting){hold=false;return 175;}
        for(int k=0;k<stop;++k)sample(k,k>=live);
        remainingRenders=live/step;
        std::thread release([]{
            std::this_thread::sleep_for(40ms);
            hold=false;
        });
        s->finishOfflineBlock();
        const bool premature=hold&&remainingRenders;
        unsigned bad=0,active=0;
        for(int k=stop;k<end;++k){
            auto [l,r]=sample(k,false);
            bad+=l!=ref[2*k]||r!=ref[2*k+1];
            active+=ref[2*k]!=0||ref[2*k+1]!=0;
        }
        release.join();
        remainingRenders=0;hold=false;
        std::cout<<"Short bounce at "<<rate<<" Hz: premature="<<premature
                 <<", misses="<<s->misses()<<", mismatches="<<bad<<", active="<<active<<std::endl;
        if(premature||s->misses()||bad||!active||s->patch()!=page||!s->status().empty())return 176;
    }
    return 0;
}
// Fill the input queue and expire even the last successful request.
// A short bounce must finish even though no new request can be sent.
// The next complete interval still owns the recovered attack.
static int saturatedBounce(const char* path){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path);
    const int delay=s->prepare(48000,192,true);
    std::vector<float> ref;
    const int n=delay+480;
    for(int k=0;k<n;++k){
        float l,r;
        if(!k)s->event(144,52,115);
        s->sample(l,r,110,false,true);
        ref.push_back(l);ref.push_back(r);
    }
    s->finishOfflineBlock();
    if(s->misses()||!s->status().empty())return 177;
    if(s->prepare(48000,192,true)!=delay)return 178;
    hold=true;s->snapshot();
    for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(1ms);
    if(!waiting){hold=false;return 179;}
    for(int k=0;k<delay+48*int(rack::Requests::capacity+1);++k){
        float l,r;
        if(k==240)s->event(144,52,115);
        s->sample(l,r,110,false,false);
    }
    if(s->status().find("overrun")==std::string::npos){hold=false;return 180;}
    unsigned bad=0,active=0;
    for(int k=0;k<n;++k){
        if(k==32){hold=false;s->finishOfflineBlock();}
        float l,r;
        s->sample(l,r,110,false,true);
        bad+=l!=ref[2*k]||r!=ref[2*k+1];
        active+=ref[2*k]!=0||ref[2*k+1]!=0;
    }
    s->finishOfflineBlock();
    std::cout<<"Short bounce after saturation: misses="<<s->misses()
             <<", expected="<<delay/48<<", mismatches="<<bad<<", active="<<active<<std::endl;
    return s->misses()!=unsigned(delay/48)||bad||!active?181:0;
}
// Sample the queue while it is empty, then send the first live buffers
// before the worker starts drawing. Exercise both the current request
// page and a new one selected by a transport reset.
static int idlePlayback(const char* path,bool restart){
    using namespace std::chrono_literals;
    auto open=[&]{return std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);};
    auto s=open();
    const int delay=s->prepare(48000,192,true);
    if(delay%48||delay<3*48)return 183;
    // With a pending frame, the worker draws when fewer than three
    // requests remain. Check every sample it should already have sent.
    const unsigned target=unsigned(delay/48)-2;
    const int n=int(target)*48;
    auto feed=[&](int k,bool offline){
        if(!k)s->event(144,52,115);
        float l,r;s->sample(l,r,110,true,offline);
        return std::pair<float,float>{l,r};
    };
    std::vector<std::pair<float,float>> ref;
    for(int k=0;k<delay+n;++k){
        auto v=feed(k,true);
        if(k>=delay)ref.push_back(v);
    }
    s->finishOfflineBlock();
    if(s->misses()||!s->status().empty())return 184;
    s.reset();s=open();
    if(s->prepare(48000,192,true)!=delay)return 185;
    holdIdle=true;s->snapshot();
    for(int j=0;j<4000&&!idlePaused;++j)std::this_thread::sleep_for(1ms);
    if(!idlePaused){holdIdle=false;return 186;}
    if(restart)s->reset();
    s->snapshot();
    for(int k=0;k<delay;++k)feed(k,false);
    remainingRenders=target+3;pauseMeter=true;holdIdle=false;
    for(int j=0;j<4000&&!meterWaiting;++j)std::this_thread::sleep_for(1ms);
    const bool paused=meterWaiting;
    const unsigned at=target+3-remainingRenders;
    unsigned bad=0,active=0;
    if(paused)for(int k=0;k<n;++k){
        bad+=feed(delay+k,false)!=ref[k];
        active+=ref[k].first!=0||ref[k].second!=0;
    }
    const auto lost=s->misses();
    remainingRenders=0;hold=false;pauseMeter=false;
    if(!paused)return 187;
    for(int k=0;k<48;++k)feed(delay+n+k,true);
    s->finishOfflineBlock();
    const bool fresh=s->snapshot().find("\"transport\":true")!=std::string::npos;
    std::cout<<"Idle playback: reset="<<restart<<", meter after "<<at<<" of "<<target
             <<" intervals, misses="<<lost<<", differing frames="<<bad<<" of "<<n
             <<", active="<<active<<", fresh="<<fresh<<std::endl;
    return at!=target||lost||bad||!active||!fresh||!s->status().empty()?188:0;
}
// Measured at 96 kHz with 1024-frame calls. Check the two recovering
// traces and the points where an extra window must still be denied.
static int lateRecovery(){
    constexpr int first[]={206,228,281,292,356,356,356,356,366,420,441,452,462,462,473,473,484};
    constexpr unsigned depth[]={124,137,183,185,241,233,225,217,220,265,279,281,284,276,279,271,273};
    constexpr int second[]={2926,2926,2937,2948,2948,2958,2969,2980,2990,3001,3044,3054,3054,3054,3054,3065,3065};
    constexpr unsigned other[]={87,79,82,84,76,79,82,84,87,90,124,127,119,111,103,106,98};
    constexpr int cluster[]={0,32,42,53,64,64,64,64};
    rack::Recovery early,late,sustained,near,weak,rebound;
    rack::Recovery enough,flat,earlyQueue,lateQueue,exact,earlyLag;
    for(int j=0;j<=16;++j){
        const int t=152+8*j,e=first[j];
        if(early.skip(t,e,depth[j],false)||late.skip(2909+8*j,second[j],other[j],false))return 189;
        if(sustained.skip(t,e,depth[j],false))return 190;
        // The first window grew by 96. The second one grew by only 54.
        if(near.skip(t,e,depth[j]+43,false)!=(j==16))return 191;
        if(enough.skip(t,e,depth[j]+42,false))return 197;
        const int level=235+64*(j/8)+cluster[j%8];
        if(flat.skip(t,level,level-t+70,false)!=(j==16))return 198;
        if(earlyQueue.skip(t,e,depth[j]+(j==14?2:0),false)!=(j==16))return 199;
        if(lateQueue.skip(t,e,depth[j]+(j==16?3:0),false)!=(j==16))return 200;
        if(earlyLag.skip(t,e+(j==14?2:0),depth[j],false)!=(j==16))return 201;
        if(exact.skip(t,e+(j==16),depth[j]+(j==16),false))return 202;
        if(weak.skip(t,j==16?486:e,depth[j]+(j==16?2:0),false)!=(j==16))return 192;
        if(rebound.skip(t,j==16?494:e,depth[j]+(j==16?10:0),false)!=(j==16))return 193;
    }
    for(int t=281;t<=485;++t)if(early.skip(t,484,553-t,false))return 194;
    for(int t=3038;t<=3066;++t)if(late.skip(t,3065,3135-t,false))return 195;
    for(int t=288;t<=344;t+=8)if(sustained.skip(t,t+204,273,false)!=(t==344))return 196;
    std::cout<<"Late recovery: shrinking backlog, rebound, sustained pressure and reserve verified"<<std::endl;
    return 0;
}
// 127-frame host calls. A late burst before the last quarter can mask
// an entire span of actual progress. Keep both the queue and time tests.
static int shortRecovery(){
    constexpr int arrivals[]={6,7,5,7,7,6,10,1};
    for(int delay:{1276,1403}){
        rack::Recovery a,b,c,d,e,f,g,h;
        const int final=(77*127-delay-1)/48-128;
        const int lastDepth=(77*127)/48-128;
        int count=28;
        for(int tick=0;tick<=128;++tick){
            if(tick&&tick%16==0)count+=arrivals[tick/16-1];
            int deadline=(count*127-delay-1)/48-1;
            unsigned depth=(count*127)/48-tick;
            const int extra=64-final;
            const bool end=tick==128;
            if(a.skip(tick,deadline,depth,false))return 203;
            if(b.skip(tick,deadline+extra,depth+extra,false))return 204;
            if(c.skip(tick,deadline+extra+1,depth+extra+1,false)!=end)return 205;
            if(d.skip(tick,deadline,depth+(end?7:0),false)!=end)return 206;
            if(e.skip(tick,deadline+(end?7:0),depth,false)!=end)return 207;
            if(f.skip(tick,deadline,depth+410-lastDepth,false)!=end)return 208;
            if(g.skip(tick,deadline,depth+409-lastDepth,false))return 209;
            if(h.skip(tick,deadline+(end?8:0),depth+(end?8:0),false)!=end)return 210;
        }
        for(int tick=129;tick<=192;++tick)
            if(a.skip(tick,tick+final-1,lastDepth,false)!=(tick==192))return 211;
    }
    std::cout<<"Short recovery: reserve, queue depth, both host delays and retry limit verified"<<std::endl;
    return 0;
}
// A note belongs to the receiver selected when it entered the host.
// Cross an edit within a step, while the worker folds expired intervals,
// and after the host can no longer enqueue a complete request.
static int midiTarget(const char* path){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path,rack::Ensemble::Scheduling::serial);
    const auto on=s->patch();
    const auto midi=on.find("\"midi\":\"auto\""),view=on.find("\"hardware\"");
    if(midi==on.npos||view==on.npos)return 212;
    auto off=on,other=on,same=on,page=on;
    off.replace(midi,13,"\"midi\":\"off\"");
    other.replace(midi,13,"\"midi\":\"n1\"");
    same.replace(midi,13,"\"midi\":\"n2\"");
    page.replace(view,10,"\"imprint\"");
    auto invalid=off;
    const auto listen=invalid.find("\"listen\":\"n");
    if(listen==on.npos)return 213;
    invalid[listen+11]='9';
    enum Pass { original,display,explicitTarget,rejected,disabled,moved,returned,fresh,mixed,packed };
    unsigned failed=0,checks=0;
    for(int ticks:{0,480,560}){
        const int at=(ticks==560?513:5)*48;
        const int edge=at+(ticks?48:12);
        const int end=ticks?ticks*48:at+48;
        std::vector<float> held,attack;
        for(int pass=original;pass<=(ticks?packed:mixed);++pass){
            const int delay=s->prepare(48000,192,true);
            const auto& start=(pass==disabled||pass>=fresh)?off:(pass==moved?other:on);
            s->apply(start,start,true,{},true);
            if(!s->status().empty())return 214;
            const auto saved=s->patch();
            const auto before=s->version();
            hold=true;s->snapshot();
            for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(1ms);
            if(!waiting){hold=false;return 215;}
            for(int k=0;k<end;++k){
                if(k==at&&pass!=fresh){
                    if(pass==packed)for(int j=0;j<61;++j)s->event(176,64,0);
                    s->event(224,0,96);s->event(176,64,127);s->event(144,52,115);
                }
                if(k==edge&&pass!=original){
                    const auto& p=pass==display?page:(pass==explicitTarget?same:
                        (pass==rejected?invalid:(pass==returned?off:on)));
                    s->apply(p,p,false,p);
                    if(pass==returned)s->apply(on,on,false,on);
                }
                if(k==edge+1&&pass>=fresh)s->event(144,67,102);
                float l,r;s->sample(l,r,110,false,false);
            }
            hold=false;s->finishOfflineBlock();
            std::vector<float> audio;
            for(int k=0;k<delay+4800;++k){
                if(k==96&&pass>=fresh)s->event(128,67,0);
                float l,r;s->sample(l,r,110,false,true);
                if(!std::isfinite(l+r))return 216;
                audio.push_back(l);audio.push_back(r);
            }
            s->finishOfflineBlock();
            const unsigned expected=!ticks?0u:(ticks==480?unsigned(ticks-delay/48):
                unsigned(2*ticks-rack::Requests::capacity));
            if(s->misses()!=expected)return 217;
            if(pass==rejected){
                if(s->version()!=before+1||s->patch()!=saved||s->status().empty())return 218;
                // Clear the validation error before reading the overrun count.
                s->apply(on,on,true,{},true);
            }
            const auto error=s->status();
            if(expected?error.find("overrun")==error.npos:!error.empty())return 219;
            const bool audible=std::any_of(audio.begin(),audio.end(),[](float v){return std::abs(v)>1e-7f;});
            if(pass==original)held=audio;
            if(pass==fresh)attack=audio;
            const bool silent=pass==disabled||pass==moved||pass==returned;
            const bool match=silent?std::all_of(audio.begin(),audio.end(),[](float v){return v==0;}):
                audible&&audio==(pass>=fresh?attack:held);
            ++checks;
            if(!match){
                ++failed;
                std::cerr<<"MIDI target mismatch at "<<ticks<<" intervals, pass "<<pass<<std::endl;
            }
        }
    }
    std::cout<<"MIDI across target edits: "<<checks<<" cases, "<<failed<<" mismatches"<<std::endl;
    return failed?220:0;
}

// Three arrivals fit a 64-tick window at 48 kHz with 1024-frame blocks.
// The two endpoints alone conceal the drop after each burst.
static int decliningRecovery(){
    constexpr int expired[]={9968,9989,10010,10010,10010,10032,10032,10053,10053,10074,10074,10074,10096,10096,10096,10117,10117};
    constexpr unsigned depth[]={134,148,161,153,145,158,150,164,156,169,161,153,166,158,150,164,156};
    rack::Recovery live,limit,longer,queue,deadline,near,full,climbing;
    for(int i=0;i<=16;++i){
        const int tick=9955+8*i,want=expired[i];
        const unsigned n=depth[i];
        const bool end=i==16;
        if(live.skip(tick,want,n,false))return 221;
        if(limit.skip(tick,want+29,n+29,false))return 222;
        if(longer.skip(tick,want+30,n+30,false)!=end)return 223;
        if(queue.skip(tick,want,n+(i==12?3:0),false)!=end)return 224;
        if(deadline.skip(tick,want+(i==12?2:0),n,false)!=end)return 225;
        if(near.skip(tick,want,n+234,false))return 226;
        if(full.skip(tick,want,n+235,false)!=end)return 227;
        if(climbing.skip(tick,want+end,n+end,false)!=end)return 228;
    }
    for(int i=1;i<=8;++i)
        if(live.skip(10083+8*i,10117+8*i,156,false)!=(i==8))return 229;
    std::cout<<"Declining arrivals: both peaks, reserve, growth and retry limit verified"<<std::endl;
    return 0;
}
int main(int argc,char** argv){
 if(argc<2)return 2;
 if(int e=fallingPeaks())return e;
 if(int e=lateRecovery())return e;
 if(int e=shortRecovery())return e;
 if(int e=decliningRecovery())return e;
 if(int e=midiTarget(argv[1]))return e;
 if(int e=rejectedEdit(argv[1]))return e;
 if(int e=pageStrike(argv[1]))return e;
 for(bool late:{false,true})if(int e=framePriority(argv[1],late))return e;
 for(bool late:{false,true})if(int e=framePriority(argv[1],late,48000,84,{},true))return e;
 for(int rate:{44100,48000,88200,96000,192000})
    if(int e=framePriority(argv[1],true,rate,80))return e;
 // At 80 ms the two hosts land exactly on internal sample 3840.
 // Cubic lookahead has already requested tick 80 before that point.
 // Only the faster host can still need the last tap of tick 79.
 constexpr unsigned edge=80+rack::Ensemble::span;
 for(int rate:{44100,96000}){
    const int k=80*rate/1000;
    if(int e=framePriority(argv[1],true,rate,80,{k,edge,81}))return e;
    for(int offset:{1,2})
        if(int e=framePriority(argv[1],true,rate,80,{k+offset,rate==44100?edge+1:edge,81}))return e;
 }
 for(bool restart:{false,true})if(int e=idlePlayback(argv[1],restart))return e;
 if(int e=helperProject(argv[1]))return e;
 if(int e=meterHistory(argv[1]))return e;
 if(int e=meterHistory(argv[1],true))return e;
 if(int e=pendingPreview(argv[1]))return e;
 if(int e=firstStrike(argv[1]))return e;
 if(int e=briefBacklog(argv[1]))return e;
 if(int e=listenAfterRecovery(argv[1]))return e;
 if(int e=selectiveRecovery(argv[1]))return e;
 if(int e=midiRecall(argv[1]))return e;
 if(int e=playbackSetup(argv[1]))return e;
 if(int e=discardedEdits(argv[1]))return e;
 if(int e=largeBlock(argv[1]))return e;
 if(int e=loadProject(argv[1]))return e;
 if(int e=shortBounce(argv[1]))return e;
 if(int e=saturatedBounce(argv[1]))return e;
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
 // A new burst arrives with one or twenty expired intervals left.
 // The first playable block must retain the entire note history.
 for(int pause:{66,85})
    if(int e=interruption(argv[1],false,2,pause,64))return e;
 // A burst just before the window closes must not erase
 // the progress observed in that window. Compare the recovered note.
 for(unsigned steps:{60u,61u,62u,63u})
    if(int e=interruption(argv[1],false,2,85,64,steps))return e;
 // Two windows of actual progress earn one retry, never two. Keep
 // the old deadline for a constant load and the full queue reserve.
 rack::Recovery bursts,steady,close;
 for(int tick=0;tick<=192;tick+=8){
    const int end=64*(tick/64+1);
    if(bursts.skip(tick,end,end-tick+36,false)!=(tick>=192))return 146;
    if(steady.skip(tick,tick+64,100,false)!=(tick>=128))return 147;
    if(close.skip(tick,end,rack::Requests::capacity-36-64-tick%64,false)!=(tick>=128))return 148;
 }
 if(bursts.skip(193,192,36,false))return 149;
 rack::Recovery early,shortWindow,nearReserve;
 for(int tick=0;tick<=192;++tick){
    const int end=83+64*(tick/63);
    if(early.skip(tick,end,end-tick+36,false)!=(tick>=192))return 150;
    // The second burst at tick 120 leaves less than 56 ms of
    // confirmed progress. Neither it nor a full reserve earns a retry.
    if(shortWindow.skip(tick,83+64*(tick/60),119+64*(tick/60)-tick,false)!=(tick>=128))return 151;
    if(nearReserve.skip(tick,end+293,end-tick+329,false)!=(tick>=128))return 152;
 }
 // A callback arriving after the 56th completed interval differs
 // from one that already advanced the deadline while it was rendering.
 rack::Recovery between,during,under;
 for(int tick=0;tick<=192;++tick){
    const int oldEnd=83+64*(tick/60);
    const int newEnd=83+64*((tick+1)/60);
    if(between.skip(tick,oldEnd,oldEnd-tick+36,false)!=(tick>=192))return 154;
    if(during.skip(tick,oldEnd,oldEnd-tick+36,false)!=(tick>=128))return 155;
    between.progress(tick+1,oldEnd);
    during.progress(tick+1,newEnd);
    const int shortEnd=83+64*(tick/59);
    if(under.skip(tick,shortEnd,shortEnd-tick+36,false)!=(tick>=128))return 156;
    under.progress(tick+1,shortEnd);
 }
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
