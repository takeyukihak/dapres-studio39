// SPDX-License-Identifier: GPL-3.0-or-later
// D’APRÈS / Imprint. The resonator analyser shares the JS pole layout.
// No audio or analyser state is shared between instruments or instances.
#pragma once
#include <JavaScriptCore/JavaScript.h>
#include <JavaScriptCore/JSTypedArray.h>
#include <algorithm>
#include <array>
#include <cmath>
#include <cstring>

namespace rack {
namespace harmonic {
constexpr size_t bands=16, stride=11, blockSize=48;

// JSObjectGetTypedArrayBytesPtr pointers are temporary. Copy immediately
// and never retain a pointer across another JavaScriptCore API call.
template<class T, size_t size>
inline bool copy(JSContextRef ctx,JSValueRef arg,std::array<T,size>& values,bool store=false){
    const auto type=sizeof(T)==sizeof(float)?kJSTypedArrayTypeFloat32Array:kJSTypedArrayTypeFloat64Array;
    if(JSValueGetTypedArrayType(ctx,arg,nullptr)!=type)return false;
    auto array=JSValueToObject(ctx,arg,nullptr);
    if(!array||JSObjectGetTypedArrayLength(ctx,array,nullptr)!=size||
       JSObjectGetTypedArrayByteOffset(ctx,array,nullptr)!=0)return false;
    auto* ptr=JSObjectGetTypedArrayBytesPtr(ctx,array,nullptr);
    if(!ptr)return false;
    if(store)std::memcpy(ptr,values.data(),size*sizeof(T));
    else std::memcpy(values.data(),ptr,size*sizeof(T));
    return true;
}

struct Harmonics {
    std::array<double,bands*stride> bank;
    std::array<float,bands> live,top;
    std::array<float,blockSize> left,right;

    void read(size_t count,double peak,bool struck){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        for(size_t k=0;k<count;k++){
            const auto o=k*stride;
            const double x=bank[o],y=bank[o+1],gain=bank[o+2];
            double energy=0;
            for(size_t side=0;side<2;side++){
                const auto& input=side?right:left;
                const auto j=o+3+side*4;
                double a=bank[j],b=bank[j+1],c=bank[j+2],d=bank[j+3];
                for(float sample:input){
                    const double a0=a,c0=c;
                    a=x*a0-y*b+gain*sample;
                    b=y*a0+x*b;
                    c=x*c0-y*d+gain*a;
                    d=y*c0+x*d+gain*b;
                }
                bank[j]=a;bank[j+1]=b;bank[j+2]=c;bank[j+3]=d;
                energy+=c*c+d*d;
            }
            const double level=std::sqrt(2*energy);
            live[k]=peak>1.e-9&&level>1.e-8?float(level):0.f;
            if(struck)top[k]=std::max(live[k],top[k]);
        }
    }
};

inline JSValueRef process(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t n,const JSValueRef args[],JSValueRef*){
    if(n!=8||!JSValueIsNumber(ctx,args[5])||!JSValueIsNumber(ctx,args[6])||!JSValueIsBoolean(ctx,args[7]))
        return JSValueMakeBoolean(ctx,false);
    const double count=JSValueToNumber(ctx,args[5],nullptr),peak=JSValueToNumber(ctx,args[6],nullptr);
    if(!(count>=0&&count<=bands&&std::floor(count)==count&&std::isfinite(peak)))
        return JSValueMakeBoolean(ctx,false);
    Harmonics state;
    if(!copy(ctx,args[0],state.bank)||!copy(ctx,args[1],state.live)||!copy(ctx,args[2],state.top)||
       !copy(ctx,args[3],state.left)||!copy(ctx,args[4],state.right))
        return JSValueMakeBoolean(ctx,false);
    state.read(size_t(count),peak,JSValueToBoolean(ctx,args[7]));
    const bool ok=copy(ctx,args[1],state.live,true)&&copy(ctx,args[2],state.top,true)&&copy(ctx,args[0],state.bank,true);
    return JSValueMakeBoolean(ctx,ok);
}
}

inline void installHarmonics(JSGlobalContextRef ctx){
    JSStringRef name=JSStringCreateWithUTF8CString("nativeHarmonics");
    JSObjectRef fn=JSObjectMakeFunctionWithCallback(ctx,name,harmonic::process);
    JSObjectSetProperty(ctx,JSContextGetGlobalObject(ctx),name,fn,kJSPropertyAttributeReadOnly,nullptr);
    JSStringRelease(name);
}
}
