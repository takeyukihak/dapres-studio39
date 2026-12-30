// SPDX-License-Identifier: AGPL-3.0-only
#include <atomic>
#include <chrono>
#include <thread>
namespace {
std::atomic<bool> holdWorker{false},holdSecond{false},waiting{false},insideSpan{false};
void beforeSecond(){
    if(!holdSecond)return;
    insideSpan=true;
    for(int i=0;holdSecond&&i<10000;++i)
        std::this_thread::sleep_for(std::chrono::milliseconds(1));
    insideSpan=false;
}
void beforeBatch(const std::atomic<bool>& closing){
    if(!holdWorker)return;
    waiting=true;
    while(holdWorker&&!closing)std::this_thread::sleep_for(std::chrono::microseconds(100));
    waiting=false;
}
}
#define RACK_WORKER_TEST beforeBatch
#define RACK_BEFORE_SECOND beforeSecond
#include "Stream.h"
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
int main(int argc,char** argv){
 if(argc<3)return 2;
 try{
    if(int result=delivery(argv[1],rack::Machine::read(argv[2])))return result;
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
