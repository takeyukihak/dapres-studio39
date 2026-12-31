// SPDX-License-Identifier: AGPL-3.0-only
// macOS, from source root after bundling core.js and copying wasm/:
// clang++ -std=c++17 -O2 -pthread -I native tests/duplicates.cpp -framework JavaScriptCore -o /tmp/s39voices
// node tests/fixtures.mjs | /tmp/s39voices /path/to/resources
#include "Machine.h"
#include <future>
#include <iostream>
#include <sstream>

namespace {
using Samples=std::vector<float>;
enum class Mute { none,other,own,all };
struct Check {
    rack::Machine engine;
    JSObjectRef compare;
    explicit Check(const std::string& path):engine(path) {
        engine.open();
        JSValueRef e=nullptr;
        const std::string test=R"JS(
          (function(){
             const meters=JSON.parse(rackFrame()).meters
             if(meters.length!==3||meters.some(m=>m.id!==meters[0].id||
                 m.ms!==meters[0].ms||m.l!==meters[0].l||m.r!==meters[0].r))
                throw Error('Duplicate voices diverged at '+meters[0].ms+' ms')
          })
        )JS";
        auto v=JSEvaluateScript(engine.ctx,rack::JSName(test),nullptr,nullptr,1,&e);
        engine.check(e);
        compare=JSValueToObject(engine.ctx,v,&e);engine.check(e);
        JSValueProtect(engine.ctx,compare);
    }
    ~Check(){JSValueUnprotect(engine.ctx,compare);}
    Samples gate(bool sameStep,int release=128,int controller=120,int period=160,Mute mute=Mute::none){
        engine.reset();
        auto& bus=engine.io;
        bus.fill(0);bus[96]=120;
        Samples out;
        double energy=0;
        for(int i=0;i<160;++i){
            int k=99;
            if(i%period==0){bus[k++]=144;bus[k++]=60;bus[k++]=120;}
            if(i%period==(sameStep?0:1)){
                bus[k++]=release;bus[k++]=release==176?controller:60;bus[k++]=0;
            }
            // Send All Sound Off either after a complete tap in this step
            // or one step into the note's release.
            if(mute!=Mute::none&&i==(sameStep?0:2)){
                for(int ch=0;ch<16;++ch){
                    if(mute==Mute::other&&ch!=15)continue;
                    if(mute==Mute::own&&ch!=0)continue;
                    bus[k++]=176+ch;bus[k++]=120;bus[k++]=0;
                }
            }
            bus[98]=(k-99)/3;
            engine.render();
            for(int j=0;j<96;++j){
                out.push_back(bus[j]);energy+=double(bus[j])*bus[j];
            }
        }
        const bool silent=release==176||(sameStep&&(mute==Mute::own||mute==Mute::all));
        if(silent?energy!=0:!(energy>1.e-10))
            throw std::runtime_error("Short MIDI gate or panic failed");
        return out;
    }
    Samples render(bool observe,int blocks=3300){
        engine.reset();
        auto& bus=engine.io;
        bus.fill(0);bus[96]=120;bus[97]=1;
        Samples out;
        out.reserve(blocks*96);
        double energy=0;
        for(int i=0;i<blocks;++i){
            engine.render();
            if(observe&&i%40==0)engine.call(compare);
            for(int j=0;j<96;j++){
                const float sample=bus[j];
                if(!std::isfinite(sample)||std::abs(sample)>1)
                    throw std::runtime_error("Invalid stereophonic sample");
                out.push_back(sample);
                energy+=double(sample)*sample;
            }
        }
        if(!(energy>1.e-10))throw std::runtime_error("Unexpected silence");
        return out;
    }
};
void identical(const Samples& a,const Samples& b){
    if(a.size()!=b.size())throw std::runtime_error("Render length changed");
    auto result=std::mismatch(a.begin(),a.end(),b.begin());
    if(result.first!=a.end()){
        auto j=result.first-a.begin();
        std::ostringstream msg;
        msg<<"Render changed on sample "<<j/2<<" channel "<<(j%2)<<" ("<<a[j]<<" vs "<<b[j]<<")";
        throw std::runtime_error(msg.str());
    }
}
}
int main(int argc,char**argv){
    if(argc!=2)return 2;
    const std::string path=argv[1];
    std::string name;
    try{
        Check check(path);
        std::string line;
        int count=0;
        while(std::getline(std::cin,line)){
            auto tab=line.find('\t');
            if(tab==std::string::npos)throw std::runtime_error("Expected fixture from tests/fixtures.mjs");
            name=line.substr(0,tab);
            const auto patch=line.substr(tab+1);
            check.engine.patch(patch);
            const auto control=check.render(false);
            const auto measured=check.render(true);
            identical(control,measured);
            if(name=="plaits"||name=="braids"||name=="edges"||name=="elements"||
               name=="tides"||name=="tides2"||name=="inflection"){
                // A press and release in one step still needs one audible attack.
                const auto held=check.gate(false);
                identical(held,check.gate(true));
                identical(held,check.gate(true,144));
                identical(held,check.gate(true,128,120,160,Mute::other));
                identical(held,check.gate(false,128,120,160,Mute::other));
                check.gate(true,128,120,160,Mute::own);
                check.gate(true,128,120,160,Mute::all);
                check.gate(true,176);
                check.gate(true,176,123);
                identical(check.gate(false,128,120,20),check.gate(true,128,120,20));
            }
            if(name=="inflection"||name=="plaits"||name=="rings"){
                // Concurrent racks have separate VMs and DSP memories.
                auto background=std::async(std::launch::async,[&]{
                    Check other(path);
                    other.engine.patch(patch);
                    return other.render(true);
                });
                identical(control,check.render(false));
                identical(control,background.get());
            }
            std::cout<<name<<" OK"<<std::endl;
            count++;
        }
        if(count!=29)throw std::runtime_error("Expected all 29 models");
        return 0;
    }catch(const std::exception& e){
        std::cerr<<name<<" "<<e.what()<<std::endl;return 1;
    }
}
