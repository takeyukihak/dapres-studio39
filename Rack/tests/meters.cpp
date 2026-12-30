// SPDX-License-Identifier: AGPL-3.0-only
#include "Meters.h"
#include "Tracking.h"
#include <algorithm>
#include <cmath>
#include <cstring>
#include <iostream>
#include <random>

using rack::meters::Bank;
template<class T> bool same(const T& a,const T& b){
    return std::memcmp(a.data(),b.data(),a.size()*sizeof(*a.data()))==0;
}
// Compare in-place cable reduction against the single-tap reader, with
// guard values on both sides of the view and the largest legal rack.
static bool cablePeaks(){
    auto ctx=JSGlobalContextCreate(nullptr);
    if(!ctx)return false;
    rack::tracking::install(ctx);
    auto script=JSStringCreateWithUTF8CString(R"JS(
    (()=>{
     for(const count of [1,2,3,4,8,28,64,127,128]){
      const data=new Float64Array(48*count+2),view=data.subarray(1,-1),expected=[]
      data[0]=133;data[data.length-1]=134
      for(let j=0;j<count;j++){
       const a=view.subarray(j*48,j*48+48)
       for(let i=0;i<48;i++)a[i]=Math.cos(j*i*132.1496-j*20.233)*1.754
       switch(j%8){
        case 1:a.fill(-0);break
        case 2:a[47]=-Infinity;break
        case 3:a[0]=NaN;break
        case 4:a.fill(1e-303);break
        case 5:a[2]=13.625;break
        case 6:a[5]=-14.125;break
        case 7:a[28]=Infinity;a[40]=NaN;break
       }
       expected.push(nativeTrackPeak(a))
      }
      if(!nativeTrackCables(view,count)||!expected.every((x,i)=>Object.is(x,view[i])))return false
      if(data[0]!==133||data[data.length-1]!==134)return false
     }
     const buffer=new Float64Array(129*48)
     for(const n of [0,129,Infinity,NaN,1.5,-1,'1',null])if(nativeTrackCables(buffer,n))return false
     return !nativeTrackCables(new Float32Array(48),1)&&!nativeTrackCables(new Float64Array(47),1)
    })()
    )JS");
    JSValueRef error=nullptr;
    auto result=JSEvaluateScript(ctx,script,nullptr,nullptr,1,&error);
    bool ok=!error&&result&&JSValueToBoolean(ctx,result);
    JSStringRelease(script);JSGlobalContextRelease(ctx);
    return ok;
}
int main(){
    if(!cablePeaks())return 4;
    std::cout<<"Matched 365 cable peaks and rejected invalid views and counts."<<std::endl;
    Bank reference,peak,full;
    std::mt19937 random(1427);
    std::uniform_real_distribution<double> volts(-2,2);
    for(int frame=0;frame<10000;frame++){
        for(int i=0;i<48;i++){
            const double a=volts(random),b=volts(random);
            switch(frame%6){
            case 0: reference.mixL[i]=a;reference.mixR[i]=b;break;
            case 1: reference.mixL[i]=reference.mixR[i]=a;break;
            case 2: reference.mixL[i]=reference.mixR[i]=0.;break;
            case 3: reference.mixL[i]=a*1.e-36;reference.mixR[i]=-b*1.e-35; break;
            case 4: reference.mixL[i]=a*1000;reference.mixR[i]=b*500;break;
            case 5: reference.mixL[i]=i==0?1.:0.;reference.mixR[i]=i==47?-1.:0.;break;
            }
            reference.inputL[i]=float(volts(random));
            reference.inputR[i]=float(volts(random));
        }
        peak=full=reference;
        peak.history[3]=1;full.history[3]=2;
        if(!reference.monitor()||!peak.monitor()||!full.monitor())return 2;
        reference.scan();
        for(auto* mode:{&peak,&full}){
            if(!same(reference.left,mode->left)||!same(reference.right,mode->right)||
               !same(reference.levels,mode->levels)||
               std::memcmp(reference.history.data(),mode->history.data(),3*sizeof(double))||
               std::memcmp(reference.stats.data(),mode->stats.data(),(mode==&peak?2:7)*sizeof(double)))return 3;
        }
        reference.history[2]=reference.left[47];
    }
    std::cout<<"Matched every rounded channel, level, history and requested statistic across 10000 blocks."<<std::endl;
}
