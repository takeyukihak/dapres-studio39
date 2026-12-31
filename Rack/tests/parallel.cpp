// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <thread>
namespace {
std::atomic<bool> holdWorker{false},holdSecond{false},waiting{false},insideSpan{false};
std::atomic<bool> blockPeek{false},atPeek{false},atIdle{false};
std::atomic<unsigned> untilBatch{0};
void beforePeek(){
    if(!blockPeek)return;
    atPeek=true;
    for(int i=0;blockPeek&&i<10000;++i)
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    atPeek=false;
}
void beforeSecond(){
    if(!holdSecond)return;
    insideSpan=true;
    for(int i=0;holdSecond&&i<10000;++i)
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    insideSpan=false;
}
void beforeBatch(const std::atomic<bool>& closing){
    if(untilBatch&&--untilBatch==0)holdWorker=true;
    if(!holdWorker)return;
    waiting=true;
    while(holdWorker&&!closing)std::this_thread::sleep_for(std::chrono::microseconds(100));
    waiting=false;
}
}
#define RACK_WORKER_TEST beforeBatch
#define RACK_BEFORE_SECOND beforeSecond
#define RACK_BEFORE_PEEK beforePeek
#define RACK_IDLE_CHECK(desired,active,exiting) atIdle=true
#include "Stream.h"
#undef RACK_IDLE_CHECK
#undef RACK_BEFORE_PEEK
#undef RACK_BEFORE_SECOND
#undef RACK_WORKER_TEST
#include <iostream>
#include <fstream>
// Delay the second interval of an eight-interval span. At the deadline
// for its first interval the host must already have the exact stereo pair.
static int delivery(const char* path,const std::string& patch){
    using namespace std::chrono;
    auto s=std::make_unique<rack::Stream>(path);
    int delay=s->prepare(48000,192);
    s->apply(patch,patch,true);
    for(int k=0;!s->version()&&k<20000;++k)std::this_thread::sleep_for(milliseconds(1));
    if(!s->version()||!s->status().empty())return 19;
    float l,r;
    for(int k=0;k<96*48;++k)s->sample(l,r,110,true,true);
    s->finishOfflineBlock();
    if(!s->status().empty())return 20;
    holdWorker=true;s->snapshot();
    for(int k=0;!waiting&&k<4000;k++)std::this_thread::sleep_for(milliseconds(1));
    if(!waiting){holdWorker=false;return 21;}
    for(int k=0;k<8*48;++k)s->sample(l,r,110,true,false);
    holdSecond=true;holdWorker=false;
    for(int k=0;!insideSpan&&k<4000;k++)std::this_thread::sleep_for(milliseconds(1));
    if(!insideSpan){holdSecond=false;return 22;}
    float samples[96]{};double energy=0;
    for(int k=8*48;k<delay+48;k++){
        s->sample(l,r,110,true,false);
        if(k>=delay){samples[2*(k-delay)]=l;samples[2*(k-delay)+1]=r;energy+=l*l+r*r;}
    }
    bool ready=insideSpan&&!s->misses()&&energy>0;
    holdSecond=false;
    if(!ready)return 23;
    s.reset();
    rack::Machine ref(path);ref.open();ref.patch(patch);
    ref.io.fill(0);ref.io[96]=110;ref.io[97]=1;ref.io[291]=2;
    for(int k=0;k<97;k++)ref.render();
    for(int k=0;k<96;k++)if(samples[k]!=ref.io[k])return 24;
    std::cout<<"First 48 stereo frames delivered before second interval, exact match"<<std::endl;
    return 0;
}
// While assembling a parallel batch, the host mutes the rack immediately
// before sending interval 97. Compare both sides of the edit with a serial
// render, including the following 100 intervals of envelope release.
// Repeat before interval 104 with the first eight still queued.
// A pair of level edits around the same span must remain distinct.
static int muteInBatch(const char* path,const std::string& patch,bool queued=false,bool levels=false){
    using namespace std::chrono;
    if(patch.empty()||patch.front()!='{'||patch.find("\"muted\"")!=std::string::npos)return 25;
    const auto low="{\"volume\":0.05,"+patch.substr(1);
    const auto normal="{\"volume\":0.5,"+patch.substr(1);
    auto muted="{\"muted\":true,"+patch.substr(1);
    auto s=std::make_unique<rack::Stream>(path);
    int delay=s->prepare(48000,192);
    s->apply(patch,patch,true);
    for(int k=0;!s->version()&&k<20000;++k)std::this_thread::sleep_for(milliseconds(1));
    if(!s->version()||!s->status().empty())return 26;
    std::vector<float> audio;
    auto send=[&](int count,bool bounce){
        for(int k=0;k<count;k++){
            float l,r;s->sample(l,r,110,true,bounce);
            audio.push_back(l);audio.push_back(r);
        }
    };
    send(96*48,true);s->finishOfflineBlock();
    if(queued){
        holdWorker=true;s->snapshot();
        for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(milliseconds(1));
        if(!waiting){holdWorker=false;return 36;}
        if(levels)s->apply(low,low,false,patch);
        send(8*48,false);
    }else{
        blockPeek=true;send(48,false);
        for(int k=0;!atPeek&&k<4000;++k)std::this_thread::sleep_for(milliseconds(1));
        if(!atPeek){blockPeek=false;return 27;}
    }
    if(levels)s->apply(normal,normal,false,patch);
    else s->apply(muted,muted,false);
    send(48,false);blockPeek=false;holdWorker=false;
    const int changed=queued?104:97;
    send(4800+delay,true);s->finishOfflineBlock();
    if(s->misses()||!s->status().empty())return 28;
    s.reset();
    rack::Machine ref(path);ref.open();ref.patch(patch);
    double energy=0;
    for(int i=0;i<changed+101;i++){
        if(levels&&i==96)ref.patch(low);
        if(i==changed)ref.patch(levels?normal:muted);
        ref.io.fill(0);ref.io[96]=110;ref.io[97]=1;ref.io[291]=(i>=96&&i<=changed)?2:0;
        ref.render();
        for(int j=0;j<96;j++){
            if(audio[2*delay+i*96+j]!=ref.io[j])return 29;
            if(i==changed-1)energy+=ref.io[j]*ref.io[j];
        }
    }
    if(!(energy>0))return 30;
    std::cout<<(levels?"Level restored after ":"Mute after ")<<(changed-96)<<" live intervals: "<<(changed+101)*48<<" stereo frames matched"<<std::endl;
    return 0;
}
// A failed drawing update can never replace a valid loaded instrument.
static int previewFailure(const char* path,const std::string& scene,bool batch){
    rack::Ensemble audio(path);
    rack::Machine serial(path);
    audio.open();serial.open();
    const auto expected=serial.patch(scene);
    if(audio.patch(scene)!=expected)return 31;
    auto run=[&](const char* script){
        JSValueRef error=nullptr;
        JSEvaluateScript(audio.ctx,rack::JSName(script),nullptr,nullptr,1,&error);
        audio.check(error);
    };
    run("globalThis.savedJoin=rackJoin;globalThis.rackJoin=()=>{throw Error('Preview unavailable')}");
    int ticks=0;
    // Both paths must reach the first display boundary. Stop after
    // 64 intervals, with the same saved state and empty audio histories.
    auto warning=audio.prepareVoices([&]{return ++ticks<=(batch?9:64);},batch);
    run("globalThis.rackJoin=globalThis.savedJoin;delete globalThis.savedJoin");
    if(warning.find("Preview unavailable")==std::string::npos)return 32;
    serial.reset();
    // The host can probe several silent blocks before the first note, then
    // reset for playback. No voice or meter should have advanced.
    for(int k=0;k<3;k++){
        serial.io.fill(0);serial.io[96]=152;serial.io[291]=2;
        audio.io=serial.io;audio.render();serial.render();
        if(audio.concurrent()||audio.frame()!=serial.frame())return 37;
        for(int j=0;j<96;j++)if(audio.io[j]!=0||serial.io[j]!=0)return 38;
    }
    serial.reset();audio.reset();
    if(audio.frame()!=serial.frame())return 39;
    double energy=0;
    for(int i=0;i<288;++i){
        serial.io.fill(0);serial.io[96]=110;serial.io[97]=1;serial.io[291]=2;
        audio.io=serial.io;audio.render();serial.render();
        for(int j=0;j<96;++j){
            if(audio.io[j]!=serial.io[j])return 33;
            energy+=serial.io[j]*serial.io[j];
        }
        if(i%24==0&&audio.frame()!=serial.frame())return 34;
    }
    if(!(energy>0))return 35;
    std::cout<<(batch?"Batched":"Single-step")<<" recall after preview failure: 13824 exact stereo frames and 12 displays"<<std::endl;
    return 0;
}
// A silent probe of the default graph comes before the editor builds
// the wide patch. No project recall or transport reset separates them.
static int idleExpansion(const char* path,const std::string& scene){
    bool missed=false;
    for(int mode=0;mode<3;++mode){
        rack::Ensemble live(path);
        rack::Machine serial(path);
        live.open();serial.open();
        for(int i=0;i<96;i++){
            serial.io.fill(0);serial.io[96]=152;serial.io[291]=2;
            if(mode==1)serial.io[97]=1;
            if(mode==2&&(i==0||i==64)){
                serial.io[98]=1;serial.io[99]=i?128:144;serial.io[100]=54;serial.io[101]=90;
            }
            live.io=serial.io;
            live.render();serial.render();
            if(live.concurrent()||std::memcmp(live.io.data(),serial.io.data(),96*sizeof(float)))return 40;
            if(!mode)for(int j=0;j<96;++j)if(live.io[j]!=0)return 41;
            if(i%24==0&&live.frame()!=serial.frame())return 42;
        }
        if(live.checkEditFn)live.call(live.checkEditFn,JSValueMakeString(live.ctx,rack::JSName(scene)));
        if(live.patch(scene)!=serial.patch(scene))return 43;
        double energy=0;
        for(int i=0;i<192;i++){
            serial.io.fill(0);serial.io[96]=110;serial.io[97]=1;serial.io[291]=2;
            live.io=serial.io;
            live.render();serial.render();
            if(live.concurrent()!=(mode==0))missed=true;
            if(std::memcmp(live.io.data(),serial.io.data(),96*sizeof(float)))return 44;
            for(int j=0;j<96;j++)energy+=live.io[j]*live.io[j];
            if(i%24==0&&live.frame()!=serial.frame())return 45;
        }
        if(!(energy>0&&std::isfinite(energy)))return 46;
        std::cout<<"Editor expansion after "<<(mode==0?"silence":mode==1?"playback":"MIDI")
                 <<": batched="<<live.concurrent()<<", 13824 stereo frames and 12 snapshots matched"<<std::endl;
    }
    return missed?47:0;
}
// No complete request fits into this bounce. Stop after the first
// result of a live span and check every pair through the last one.
static int bounceInBatch(const char* path,const std::string& patch){
    using namespace std::chrono_literals;
    auto s=std::make_unique<rack::Stream>(path);
    const int delay=s->prepare(48000,192,true);
    s->apply(patch,patch,true);
    for(int k=0;!s->version()&&k<20000;++k)std::this_thread::sleep_for(1ms);
    if(!s->version()||!s->status().empty())return 48;
    float l,r;
    for(int k=0;k<96*48;++k)s->sample(l,r,110,true,true);
    s->finishOfflineBlock();
    holdWorker=true;s->snapshot();
    for(int k=0;!waiting&&k<4000;++k)std::this_thread::sleep_for(1ms);
    if(!waiting){holdWorker=false;return 49;}
    for(int k=0;k<8*48;++k)s->sample(l,r,110,true,false);
    for(int k=0;k<32;++k)s->sample(l,r,110,true,true);
    holdSecond=true;holdWorker=false;
    for(int k=0;!insideSpan&&k<4000;++k)std::this_thread::sleep_for(1ms);
    if(!insideSpan){holdSecond=false;return 50;}
    holdWorker=true;
    std::thread release([]{std::this_thread::sleep_for(40ms);holdSecond=false;});
    s->finishOfflineBlock();
    const bool premature=holdSecond;
    std::vector<float> samples;
    for(int k=8*48+32;k<delay+8*48;++k){
        s->sample(l,r,110,true,false);
        if(k>=delay){samples.push_back(l);samples.push_back(r);}
    }
    const unsigned misses=s->misses();
    release.join();holdWorker=false;
    s.reset();
    rack::Machine ref(path);ref.open();ref.patch(patch);
    ref.io.fill(0);ref.io[96]=110;ref.io[97]=1;ref.io[291]=2;
    unsigned bad=0;
    double energy=0;
    for(int i=0;i<104;++i){
        ref.render();
        if(i<96)continue;
        for(int k=0;k<48;++k){
            int j=(i-96)*96+2*k;
            bad+=samples[j]!=ref.io[2*k]||samples[j+1]!=ref.io[2*k+1];
            if(i==103)energy+=ref.io[2*k]*ref.io[2*k]+ref.io[2*k+1]*ref.io[2*k+1];
        }
    }
    std::cout<<"Short bounce in live batch: 384 stereo frames, premature="<<premature
             <<", misses="<<misses<<", mismatches="<<bad<<std::endl;
    return premature||misses||bad||!(energy>0)?51:0;
}
// All 29 modules are active. Keep the last five calls live and compare
// each stereo pair against an independent uninterrupted render.
static int clusteredSequence(const char* path,const std::string& patch,bool level){
    using namespace std::chrono_literals;
    constexpr int rate=96000,block=1024,stop=12,tail=5,warm=9;
    constexpr int step=rate/1000;
    static_assert((warm*block)%step==0);
    const std::array<int,16> arrivals=level
        ?std::array<int,16>{2,5,1,6,0,0,0,1,4,0,0,0,0,1,0,1}
        :std::array<int,16>{2,5,1,6,0,0,0,1,5,2,1,1,0,1,0,1};
    int total=stop;
    for(int n:arrivals)total+=n;
    const int end=(warm+total)*block;
    std::vector<std::pair<float,float>> ref;
    auto paused=[]{
        for(int i=0;i<4000&&(untilBatch||!waiting);++i)std::this_thread::sleep_for(1ms);
        if(!untilBatch&&waiting)return true;
        untilBatch=0;holdWorker=false;return false;
    };
    for(int pass=0;pass<2;++pass){
        auto s=std::make_unique<rack::Stream>(path);
        const int delay=s->prepare(rate,block);
        s->apply(patch,patch,true);
        for(int k=0;!s->version()&&k<20000;++k)std::this_thread::sleep_for(1ms);
        if(!s->version()||!s->status().empty()||s->prepare(rate,block,true)!=delay)return 52;
        unsigned bad=0,active=0;
        auto feed=[&](int blocks,bool offline,bool compare=false){
            for(int k=0;k<blocks*block;++k){
                float l,r;s->sample(l,r,110,true,offline);
                if(!compare)continue;
                if(!pass)ref.emplace_back(l,r);
                else if(l!=ref[k].first||r!=ref[k].second)++bad;
                active+=l!=0||r!=0;
            }
        };
        feed(warm,true);s->finishOfflineBlock();
        if(s->misses()||!s->status().empty())return 53;
        if(!pass){
            feed(total,true);feed(tail,true,true);
            s->finishOfflineBlock();
            if(s->misses()||!active||!s->status().empty())return 54;
            continue;
        }
        holdWorker=true;s->snapshot();
        if(!paused())return 55;
        feed(stop,false);
        for(int count:arrivals){
            untilBatch=1;holdWorker=false;
            if(!paused())return 56;
            feed(count,false);
        }
        atIdle=false;holdWorker=false;
        for(int i=0;!atIdle&&i<10000;++i)std::this_thread::sleep_for(1ms);
        // Include the final cubic interpolation tap at this sample rate.
        const int lastTap=(end+tail*block-delay+2)/step;
        if(!atIdle||lastTap>=end/step)return 57;
        const unsigned lost=s->misses();
        const unsigned expected=(end-delay+2)/step+1-warm*block/step;
        feed(tail,false,true);
        std::cout<<"Clustered playback: "<<(level?"level ":"growing ")<<lost<<" initial misses, "<<s->misses()-lost
                 <<" additional, "<<bad<<" of "<<tail*block<<" stereo frames differ, "
                 <<active<<" active"<<std::endl;
        if(lost!=expected||lost!=s->misses()||!active||
           s->status().find("overrun")==std::string::npos)return 58;
        if(bad)return 59;
    }
    return 0;
}
static int clusteredPlayback(const char* path,const std::string& patch){
    if(int e=clusteredSequence(path,patch,false))return e;
    return clusteredSequence(path,patch,true);
}
// 48 kHz, 1,024 frames. Repeat the order of callbacks observed between
// ticks 9955 and 10083 with the same 48-frame phase. With three host
// arrivals in the second window, its endpoints are both 35 ticks late.
// Compare the first four fully playable callbacks after the burst.
static int decliningPeaks(const char* path,const std::string& patch){
    using namespace std::chrono_literals;
    constexpr int rate=48000,block=1024,step=48,stop=14,tail=4;
    constexpr std::array<int,16> arrivals{1,1,0,0,1,0,1,0,1,0,0,1,0,0,1,0};
    int end=stop*block;
    for(int n:arrivals)end+=n*block;
    std::vector<std::pair<float,float>> ref;
    auto paused=[]{
        for(int k=0;k<4000&&(untilBatch||!waiting);++k)std::this_thread::sleep_for(1ms);
        if(!untilBatch&&waiting)return true;
        untilBatch=0;holdWorker=false;return false;
    };
    for(int pass=0;pass<2;++pass){
        auto s=std::make_unique<rack::Stream>(path);
        const int delay=s->prepare(rate,block);
        s->apply(patch,patch,true);
        for(int k=0;!s->version()&&k<20000;++k)std::this_thread::sleep_for(1ms);
        if(!s->version()||!s->status().empty()||s->prepare(rate,block,true)!=delay)return 60;
        const int warm=((stop*block-delay-1)/step-14)*step;
        if(warm<=0||(end-delay-1)/step-warm/step-16*8!=35)return 61;
        unsigned bad=0,active=0;
        auto feed=[&](int frames,bool offline,bool compare=false){
            for(int k=0;k<frames;++k){
                float l,r;s->sample(l,r,110,true,offline);
                if(!compare)continue;
                if(!pass)ref.emplace_back(l,r);
                else if(l!=ref[k].first||r!=ref[k].second)++bad;
                active+=l!=0||r!=0;
            }
        };
        feed(warm,true);s->finishOfflineBlock();
        if(s->misses()||!s->status().empty())return 62;
        if(!pass){
            feed(end-warm,true);feed(tail*block,true,true);
            s->finishOfflineBlock();
            if(s->misses()||!active||!s->status().empty())return 63;
            continue;
        }
        holdWorker=true;s->snapshot();
        if(!paused())return 64;
        feed(stop*block-warm,false);
        for(int count:arrivals){
            untilBatch=1;holdWorker=false;
            if(!paused())return 65;
            feed(count*block,false);
        }
        atIdle=false;holdWorker=false;
        for(int i=0;!atIdle&&i<10000;++i)std::this_thread::sleep_for(1ms);
        if(!atIdle||(end+tail*block-delay-1)/step>=end/step)return 66;
        const unsigned lost=s->misses();
        const unsigned expected=(end-delay-1)/step+1-warm/step;
        feed(tail*block,false,true);
        std::cout<<"Declining callback peaks: "<<lost<<" initial misses, "<<s->misses()-lost
                 <<" additional, "<<bad<<" of "<<tail*block<<" stereo frames differ, "
                 <<active<<" active"<<std::endl;
        if(lost!=expected||lost!=s->misses()||!active||
           s->status().find("overrun")==std::string::npos)return 67;
        if(bad)return 68;
    }
    return 0;
}

int main(int argc,char** argv){
 if(argc<3)return 2;
 try{
    if(int result=idleExpansion(argv[1],rack::Machine::read(argv[2])))return result;
    for(bool batch:{false,true})
        if(int result=previewFailure(argv[1],rack::Machine::read(argv[2]),batch))return result;
    if(int result=delivery(argv[1],rack::Machine::read(argv[2])))return result;
    if(int result=decliningPeaks(argv[1],rack::Machine::read(argv[2])))return result;
    if(int result=clusteredPlayback(argv[1],rack::Machine::read(argv[2])))return result;
    if(int result=bounceInBatch(argv[1],rack::Machine::read(argv[2])))return result;
    if(int result=muteInBatch(argv[1],rack::Machine::read(argv[2])))return result;
    if(int result=muteInBatch(argv[1],rack::Machine::read(argv[2]),true))return result;
    if(int result=muteInBatch(argv[1],rack::Machine::read(argv[2]),true,true))return result;
    rack::Machine reference(argv[1]);
    rack::Ensemble live(argv[1]);
    live.open();reference.open();
    int frames=0,meters=0;
    for(int n=2;n<argc;n++){
        auto patch=reference.read(argv[n]);
        if(live.patch(patch)!=reference.patch(patch))return 4;
        for(int i=0;i<192;i++){
            for(rack::Machine* m:{&reference,static_cast<rack::Machine*>(&live)}){
                m->io[96]=i<73?110:134;
                m->io[97]=1;
                m->io[98]=(i==80||i==117)?1:0;
                m->io[99]=i==80?144:128;m->io[100]=54;m->io[101]=90;
                m->io[291]=2;
            }
            reference.render();live.render();
            for(int j=0;j<96;j++){
                if(!std::isfinite(live.io[j])||live.io[j]!=reference.io[j]){
                    std::cerr<<argv[n]<<" block "<<i<<" sample "<<j<<" "<<live.io[j]<<" vs "<<reference.io[j]<<std::endl;
                    return 5;
                }
            }
            frames+=48;
            if(i%25==0||i%48==47){
                const auto a=reference.frame(),b=live.frame();
                if(a!=b){
                    std::cerr<<argv[n]<<" block "<<i<<" meter mismatch"<<std::endl;
                    std::ofstream("check-serial.json")<<a;std::ofstream("check-parallel.json")<<b;
                    return 6;
                }
                ++meters;
            }
        }
    }
    // Every frame in a span has a separate host request. Exercise
    // changing tempo, note and controller states across all span sizes.
    reference.reset();live.reset();
    const auto fan=reference.read(argv[2]);
    reference.patch(fan);live.patch(fan);
    reference.io.fill(0);reference.io[97]=1;reference.io[291]=2;
    live.io=reference.io;reference.render();live.render();
    if(!live.concurrent())return 12;
    rack::Ensemble::Batch data{};
    int t=0;
    for(int k=0;k<96;k++){
        unsigned count=k%rack::Ensemble::span+1;
        for(unsigned i=0;i<count;i++,t++){
            auto& v=data[i];v.fill(0);v[96]=90+t%77;v[97]=1;v[291]=2;
            if(t%11==0||t%11==6){
                v[98]=1;v[99]=t%11==0?144:128;v[100]=48+(t/11)%20;v[101]=99;
            }
        }
        auto requests=data;
        live.renderBatch(data,count);
        for(unsigned i=0;i<count;i++){
            reference.io=requests[i];reference.render();
            for(int j=0;j<96;j++)if(reference.io[j]!=data[i][j])return 13;
            frames+=48;
        }
        if(reference.frame()!=live.frame())return 14;
        ++meters;
    }
    // Re-preparing a loaded instrument need not restore its preset again.
    // Check an offline-first start, a live start, both mode transitions
    // and a new live start after the last batch, with no intervening edits.
    for(int pass=0;pass<3;++pass){
        reference.reset();live.reset();
        if(pass==1){
            // Force the reference to rebuild while the live path can reuse
            // a freshly reset graph. The first frame must already agree.
            reference.patch(fan);
            reference.reset();live.reset();
            if(reference.frame()!=live.frame())return 18;
            ++meters;
        }
        for(int i=0;i<144;++i){
            reference.io.fill(0);reference.io[96]=120;reference.io[97]=1;
            reference.io[291]=pass==0?(i<48?0:2):(pass==1&&i>=48&&i<96?0:2);
            if(i==8||i==111){
                reference.io[98]=1;reference.io[99]=i==8?144:128;
                reference.io[100]=56;reference.io[101]=96;
            }
            live.io=reference.io;
            reference.render();live.render();
            if(!live.concurrent())return 15;
            for(int j=0;j<96;++j)if(reference.io[j]!=live.io[j])return 16;
            frames+=48;
            if(i%12==11){
                if(reference.frame()!=live.frame())return 17;
                ++meters;
            }
        }
    }
    std::cout<<"Verified host reset and offline/live transitions"<<std::endl;
    std::cout<<"Matched serial rendering for "<<frames<<" stereo frames and "<<meters<<" displays"<<std::endl;
 }catch(const std::exception& e){std::cerr<<e.what()<<std::endl;return 7;}
}
