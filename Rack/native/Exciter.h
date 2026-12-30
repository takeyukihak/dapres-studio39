// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "Sources.h"

namespace rack::exciter {
// The two gate reads, 13 ADC ranks and audio lanes use different clocks.
// Keep the same sample order as ElementsRun, including the shared noise
// generator. All JSC access goes through bounded, immediate copies.
inline bool prepare(const sources::Call& c,size_t u,size_t pinOffset){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    double e[64],p[11],frames[16];
    float l[32]{},r[32]{},pin[36]{},bus[16*48],audio[2][32];
    if(!c.copy(6,e)||!c.copy(7,p)||!c.copy(8,frames))return false;
    if(!(p[0]>=0&&p[0]<=65535&&p[8]>=0&&p[8]<=UINT32_MAX))return false;
    const int mask=int(p[0]);
    const bool gate=p[1]!=0,hit=p[2]!=0,external=p[3]!=0,press=p[4]!=0;
    const double offset=p[5],phase=p[6],rate=p[7],carry=p[9];
    uint32_t seed=uint32_t(p[8]);
    double held=p[10];
    if(mask&&!c.copy(5,bus))return false;
    if(external&&(!c.copy(3,l)||!c.copy(4,r)))return false;
    const bool scanned=e[28]>=3;
    int connected=mask;
    for(int j=0;j<16;j++){
        const int bit=1<<j,k=j*48;
        const bool patched=(mask&bit)!=0;
        double src=e[30+j];
        if(!src){
            if(j==2)src=5;
            else if(j==4||j==5)src=external?j-1:1;
            else if(j==1||j>=6){
                const double normal=e[26];
                src=normal==1?7:normal==2?5:normal==3?3:normal==4?4:
                    normal==5?(j>=6&&j<11?3:4):normal==6?-1:1;
            }
        }
        if(src!=1)connected|=bit;
        auto source=[&](double i)->double{
            if(src==2)return e[46+j]*.001;
            if(src==3||src==4)return external?5.*(src==3?l:r)[int(i*2/3)]:0.;
            if(src==5)return gate&&(!hit||i>=offset)?5.:0.;
            if(src==6)return i<carry||(hit&&i>=offset)?5.:0.;
            if(src==7)return 5*std::sin(6.283185307179586*(phase+i*rate));
            if(src==8){
                seed=seed*1664525u+1013904223u;
                return 5*(seed/2147483648.-1);
            }
            return 0.;
        };
        for(int half=0;half<2;half++){
            const double i=half*24+(scanned?frames[j]:0);
            if(!(i>=0&&i<48))return false;
            double v=patched?bus[k+int(i)]:src==0&&j==3?10*e[7]-5:src==-1?5:source(i);
            if(j==2){
                const double previous=held;held=0;
                if(e[28]==1&&patched&&v<1){
                    // A warm start captures gates between the 2 kHz reads.
                    for(int t=1;t<24;t++)if(bus[k+int(i)+t]>=1){held=bus[k+int(i)+t];break;}
                }
                if(e[28]==1&&previous&&v<1)v=previous;
                pin[half*18+17]=press||(e[63]&&gate&&(!hit||i>=offset))?5.f:0.f;
            }
            pin[half*18+j]=v&&!std::isnan(v)?float(v):0.f;
        }
        if(j==4||j==5){
            for(int n=0;n<32;n++){
                const int i=(n*3)>>1;
                double sample;
                if(patched){
                    const double x=bus[k+i];
                    sample=((n&1)?(x+bus[k+i+1])*.5:x)*.2;
                }else if(src==3||src==4)sample=external?(src==3?l:r)[n]:0.;
                else sample=source(i)*.2;
                audio[j-4][n]=sample&&!std::isnan(sample)?float(std::clamp(sample,-1.,1.)):0.f;
            }
        }
    }
    pin[16]=pin[34]=float(connected);
    p[8]=seed;p[10]=held;
    return c.copy(0,pin,true,pinOffset)&&c.copy(0,audio[0],true,u)&&
           c.copy(0,audio[1],true,u+96)&&c.copy(7,p,true);
}

inline void interpolate(const float* src,float (&out)[48]){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
    // Each output must round only once, after the double-precision sum.
    for(int i=0;i<48;i++){
        const int j=i*2/3;
        const double x=src[j];
        out[i]=float(j==31?x:x+(src[j+1]-x)*(i*2./3-j));
    }
}
inline bool taps(const sources::Call& c,size_t u,size_t q){
    float input[128],output[128],il[48],ir[48],l[48],r[48];
    if(!c.copy(0,input,false,u)||!c.copy(0,output,false,q))return false;
    interpolate(input,il);interpolate(input+96,ir);
    interpolate(output,l);interpolate(output+96,r);
    return c.copy(3,il,true)&&c.copy(4,ir,true)&&c.copy(5,l,true)&&c.copy(6,r,true);
}

inline JSValueRef run(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef*){
    const sources::Call c{ctx,args};
    if(count!=7&&count!=9)return c.result(false);
    const double u=c.number(1),offset=c.number(2);
    if(!(u>=0&&u<=UINT32_MAX&&offset>=0&&offset<=UINT32_MAX))return c.result(false);
    return c.result(count==9?prepare(c,size_t(u),size_t(offset)):taps(c,size_t(u),size_t(offset)));
}
inline void install(JSGlobalContextRef ctx){
    auto name=JSStringCreateWithUTF8CString("rackExciter");
    auto global=JSContextGetGlobalObject(ctx);
    if(!JSObjectHasProperty(ctx,global,name)){
        auto fn=JSObjectMakeFunctionWithCallback(ctx,name,run);
        JSObjectSetProperty(ctx,global,name,fn,kJSPropertyAttributeReadOnly,nullptr);
    }
    JSStringRelease(name);
}
}
