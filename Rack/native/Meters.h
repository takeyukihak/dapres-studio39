// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <JavaScriptCore/JavaScript.h>
#include <JavaScriptCore/JSTypedArray.h>
#include <algorithm>
#include <cmath>
#include <array>
#include <cstring>

namespace rack {
namespace meters {
// These are whole, non-shared, zero-offset typed arrays owned by the loaded
// engine. Validate the shape before obtaining any native pointers.
template<typename T> inline T* array(JSContextRef ctx, JSValueRef value, size_t n){
    const auto kind=sizeof(T)==4?kJSTypedArrayTypeFloat32Array:kJSTypedArrayTypeFloat64Array;
    if(!value||JSValueGetTypedArrayType(ctx,value,nullptr)!=kind)return nullptr;
    auto obj=JSValueToObject(ctx,value,nullptr);
    if(!obj||JSObjectGetTypedArrayLength(ctx,obj,nullptr)<n||JSObjectGetTypedArrayByteOffset(ctx,obj,nullptr)!=0)return nullptr;
    return static_cast<T*>(JSObjectGetTypedArrayBytesPtr(ctx,obj,nullptr));
}
template<typename T,size_t N>
inline bool copy(JSContextRef ctx,JSValueRef value,std::array<T,N>& v,bool write=false){
    auto ptr=array<T>(ctx,value,N);
    if(!ptr)return false;
    if(write)std::memcpy(ptr,v.data(),sizeof(T)*N);
    else std::memcpy(v.data(),ptr,sizeof(T)*N);
    return true;
}
inline JSValueRef scan(JSContextRef c,JSObjectRef,JSObjectRef,size_t n,const JSValueRef a[],JSValueRef*){
    if(n!=4||!JSValueIsNumber(c,a[2]))return JSValueMakeBoolean(c,false);
    double last=JSValueToNumber(c,a[2],nullptr);
    std::array<float,48> l,r;
    std::array<double,7> d;
    if(!copy(c,a[0],l)||!copy(c,a[1],r))return JSValueMakeBoolean(c,false);
    double pl=0,pr=0,aa=0,bb=0,ab=0,dd=0,z=0;
    for(int j=0;j<48;j++){
        const double x=l[j],y=r[j],dx=x-last;
        aa+=x*x;bb+=y*y;ab+=x*y;dd+=dx*dx;
        pl=std::max(pl,std::abs(x));pr=std::max(pr,std::abs(y));
        if(last<=0&&x>0)++z;
        last=x;
    }
    d[0]=pl;d[1]=pr;d[2]=aa;d[3]=bb;d[4]=ab;d[5]=dd;d[6]=z;
    return JSValueMakeBoolean(c,copy(c,a[3],d,true));
}
inline JSValueRef monitor(JSContextRef c,JSObjectRef,JSObjectRef,size_t n,const JSValueRef a[],JSValueRef*){
    if(n!=8)return JSValueMakeBoolean(c,false);
    std::array<double,48> xl,xr;
    std::array<float,48> il,ir,l,r;
    std::array<float,4> levels;
    std::array<double,2> state;
    if(!copy(c,a[0],xl)||!copy(c,a[1],xr)||!copy(c,a[2],il)||
       !copy(c,a[3],ir)||!copy(c,a[7],state))return JSValueMakeBoolean(c,false);
    double dcL=state[0],dcR=state[1],pl=0,pr=0;
    float u=0,v=0;
    for(int j=0;j<48;j++){
        const double x=xl[j],y=xr[j];
        if(!std::isfinite(x+y))return JSValueMakeBoolean(c,false);
        pl=std::max(pl,std::abs(x));pr=std::max(pr,std::abs(y));
        u=std::max(u,std::abs(il[j]));v=std::max(v,std::abs(ir[j]));
        dcL+=.0013*(x-dcL);dcR+=.0013*(y-dcR);
        l[j]=float(.58*std::tanh(.66*(x-dcL)));
        r[j]=float(.58*std::tanh(.66*(y-dcR)));
    }
    state[0]=dcL;state[1]=dcR;
    levels[0]=float(pl);levels[1]=float(pr);levels[2]=u;levels[3]=v;
    return JSValueMakeBoolean(c,copy(c,a[4],l,true)&&copy(c,a[5],r,true)&&copy(c,a[6],levels,true)&&copy(c,a[7],state,true));
}
inline void install(JSGlobalContextRef ctx){
    auto put=[ctx](const char* key,JSObjectCallAsFunctionCallback function){
        auto name=JSStringCreateWithUTF8CString(key);
        auto value=JSObjectMakeFunctionWithCallback(ctx,name,function);
        JSObjectSetProperty(ctx,JSContextGetGlobalObject(ctx),name,value,kJSPropertyAttributeReadOnly,nullptr);
        JSStringRelease(name);
    };
    put("nativeMonitor",monitor);put("nativeScan",scan);
}
}
}
