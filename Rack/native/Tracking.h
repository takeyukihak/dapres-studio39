// SPDX-License-Identifier: GPL-3.0-or-later
// Exact meter reductions for 48-sample rack blocks. The caller owns all
// state, including the interval between two hardware lamp packets.
#pragma once
#include <JavaScriptCore/JavaScript.h>
#include <JavaScriptCore/JSTypedArray.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>

namespace rack {
namespace tracking {
// Access a subview of a typed array, including firmware traces in linear
// memory. Consume its bytes immediately, before any other JSC API call.
template<class T>
inline T* view(JSContextRef ctx,JSValueRef arg,size_t start,size_t size){
    const auto type=sizeof(T)==1?kJSTypedArrayTypeUint8Array:
                    sizeof(T)==4?kJSTypedArrayTypeFloat32Array:kJSTypedArrayTypeFloat64Array;
    if(JSValueGetTypedArrayType(ctx,arg,nullptr)!=type)return nullptr;
    auto a=JSValueToObject(ctx,arg,nullptr);
    if(!a)return nullptr;
    const size_t len=JSObjectGetTypedArrayLength(ctx,a,nullptr);
    if(start>len||size>len-start)return nullptr;
    const auto offset=JSObjectGetTypedArrayByteOffset(ctx,a,nullptr);
    auto buf=JSObjectGetTypedArrayBuffer(ctx,a,nullptr);
    if(!buf)return nullptr;
    const auto bytes=JSObjectGetArrayBufferByteLength(ctx,buf,nullptr);
    if(offset%sizeof(T)||bytes<offset||len>(bytes-offset)/sizeof(T))return nullptr;
    auto ptr=static_cast<unsigned char*>(JSObjectGetArrayBufferBytesPtr(ctx,buf,nullptr));
    return ptr?reinterpret_cast<T*>(ptr+offset)+start:nullptr;
}
template<class T> inline double peak(const T* p){
    double high=0;
    for(int i=0;i<48;i++){
        const double x=std::abs(double(p[i]));
        if(std::isnan(x))return x;
        high=std::max(high,x);
    }
    return high;
}
// Reduce a private copy of each distinct local cable in one call. The
// prefix is written only after its corresponding input has been read.
inline JSValueRef cables(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t n,const JSValueRef args[],JSValueRef*){
    if(n!=2||!JSValueIsNumber(ctx,args[1]))return JSValueMakeBoolean(ctx,false);
    const double count=JSValueToNumber(ctx,args[1],nullptr);
    if(!(count>=1&&count<=128&&count==std::floor(count)))return JSValueMakeBoolean(ctx,false);
    auto values=view<double>(ctx,args[0],0,48*size_t(count));
    if(!values)return JSValueMakeBoolean(ctx,false);
    for(size_t i=0;i<size_t(count);++i)values[i]=peak(values+i*48);
    return JSValueMakeBoolean(ctx,true);
}
inline JSValueRef maximum(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t n,const JSValueRef args[],JSValueRef*){
    if(n==1||n==2){
        const int start=n==2&&JSValueToBoolean(ctx,args[1])?48:0;
        if(auto x=view<float>(ctx,args[0],start,48))return JSValueMakeNumber(ctx,peak(x));
        if(auto x=view<double>(ctx,args[0],start,48))return JSValueMakeNumber(ctx,peak(x));
    }
    return JSValueMakeUndefined(ctx);
}
// All gate masks in the firmware are small integers. Keep conversion
// defined for a nonfinite or out-of-range value as well.
inline int bits(float x){
    if(x>=-2147483648.0&&x<2147483648.0)return int(x);
    if(!std::isfinite(x))return 0;
    const auto y=std::fmod(double(x),4294967296.);
    return int(y>=2147483648.?y-4294967296.:y< -2147483648.?y+4294967296.:y);
}
inline bool active(float x){return x!=0&&!std::isnan(x);}
inline bool scan(JSContextRef ctx,const JSValueRef in[],int op,double* m){
    switch(op){
    case 0:{ // Peaks, two independent rising gates.
        auto t=view<float>(ctx,in[0],0,48*16);
        if(!t)return false;
        int x=0,y=0;
        for(int i=0;i<48*16&&!(x&&y);i+=16){
            x|=bits(t[i])&1;y|=bits(t[i+8])&1;
        }
        m[0]=x;m[1]=y;
        return true;
    }
    case 1:{ // Marbles, retain the last signed value at each maximum.
        auto g=view<uint8_t>(ctx,in[1],0,48);
        if(!g)return false;
        int gates=0,changed=0;
        for(int i=0;i<48;i++)gates|=g[i];
        auto t=view<float>(ctx,in[0],0,48*5);
        if(!t)return false;
        for(int i=0;i<48*5;i+=5){
            changed|=bits(t[i]);
            for(int j=0;j<4;j++){
                const auto x=t[i+1+j];
                if(std::abs(x)>=std::abs(m[2+j]))m[2+j]=x;
            }
        }
        m[0]=gates;m[1]=changed;
        return true;
    }
    case 2:{ // Grids, hold after the last shift-register transition.
        auto t=view<uint8_t>(ctx,in[0],0,48);
        if(!t)return false;
        int mask=bits(m[0]),hold=bits(m[1]),pattern=bits(m[2]),lights=0;
        for(int i=0;i<48;i++){
            if(mask!=t[i]){
                mask=t[i];
                if(mask){hold=0;pattern=mask&7;}
                else hold=(200-1)*6+1;
            }
            if(hold>0&&!--hold)pattern=0;
            lights|=pattern;
        }
        m[0]=mask;m[1]=hold;m[2]=pattern;m[3]=lights;
        return true;
    }
    case 3:{ // Branches, retain polarity until its independent delay expires.
        auto t=view<float>(ctx,in[0],0,48*16);
        if(!t)return false;
        for(int j=0;j<2;j++){
            int delay=bits(m[j]),decision=bits(m[2+j]),light=0;
            for(int i=j*8;i<48*16;i+=16){
                if(active(t[i])||m[4+j])delay=511;
                if(active(t[i+1]))decision=active(t[i+2])?-1:1;
                if(delay>0&&!--delay)decision=0;
                if(decision)light=decision;
            }
            m[j]=delay;m[2+j]=decision;m[4+j]=light;
        }
        return true;
    }
    case 4:{ // Edges, patched inputs override their normalled gates.
        const int mask=bits(m[0]);
        const auto start=m[1];
        if(!(start>=0&&start<=2147483647))return false;
        auto t=view<float>(ctx,in[0],0,48*32);
        if(!t)return false;
        int seen=0;
        for(int j=0;j<4;j++)if(!(mask&(1<<(3*j))))
            for(int k=0;k<48;k++)if(active(t[k*32+8*j+4])){seen|=1<<j;break;}
        if(mask&585){
            auto a=view<float>(ctx,in[1],size_t(start),48*4);
            if(!a)return false;
            for(int j=0;j<4;j++)if(mask&(1<<(3*j)))
                for(int k=0;k<48;k++)if(a[j*48+k]>.5){seen|=1<<j;break;}
        }
        m[0]=seen;
        return true;
    }
    case 5:{ // Bipolar mixer lamps retain each polarity independently.
        auto p=view<double>(ctx,in[0],0,48);
        if(!p)return false;
        float positive=float(m[0]),negative=float(m[1]);
        for(int i=0;i<48;i++){
            const double v=p[i]*m[2];
            if(v>positive)positive=float(v);
            if(-v>negative)negative=float(-v);
        }
        m[0]=positive;m[1]=negative;
        return true;
    }
    }
    return false;
}
inline JSValueRef lamps(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t n,const JSValueRef args[],JSValueRef*){
    if(n!=4||!JSValueIsNumber(ctx,args[0]))return JSValueMakeBoolean(ctx,false);
    const auto op=JSValueToNumber(ctx,args[0],nullptr);
    if(!(op>=0&&op<=5))return JSValueMakeBoolean(ctx,false);
    double m[6];
    auto src=view<double>(ctx,args[1],0,6);
    if(!src)return JSValueMakeBoolean(ctx,false);
    std::memcpy(m,src,sizeof m);
    if(!scan(ctx,args+2,int(op),m))return JSValueMakeBoolean(ctx,false);
    auto dst=view<double>(ctx,args[1],0,6);
    if(!dst)return JSValueMakeBoolean(ctx,false);
    std::memcpy(dst,m,sizeof m);
    return JSValueMakeBoolean(ctx,true);
}
// Quantize only the outgoing snapshot. Inputs are Float32, so their
// product by 100000 is exactly representable in double precision.
inline JSValueRef plot(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t n,const JSValueRef args[],JSValueRef*){
    if(n!=1)return JSValueMakeUndefined(ctx);
    const auto type=JSValueGetTypedArrayType(ctx,args[0],nullptr);
    if(type!=kJSTypedArrayTypeFloat32Array)return JSValueMakeUndefined(ctx);
    const auto count=JSObjectGetTypedArrayLength(ctx,JSValueToObject(ctx,args[0],nullptr),nullptr);
    if(count!=32&&count!=256)return JSValueMakeUndefined(ctx);
    auto src=view<float>(ctx,args[0],0,count);
    if(!src)return JSValueMakeUndefined(ctx);
    double out[256];
    for(size_t j=0;j<count;j++){
        const double x=src[j]*100000.;
        const double base=std::floor(x);
        out[j]=(base+(x-base>=.5))/100000.;
    }
    JSValueRef values[256];
    auto zero=JSValueMakeNumber(ctx,0);
    for(size_t j=0;j<count;j++)
        values[j]=out[j]==0?zero:JSValueMakeNumber(ctx,out[j]);
    return JSObjectMakeArray(ctx,count,values,nullptr);
}
inline void install(JSGlobalContextRef ctx){
    auto add=[&](const char* id,JSObjectCallAsFunctionCallback fn){
        auto name=JSStringCreateWithUTF8CString(id);
        auto value=JSObjectMakeFunctionWithCallback(ctx,name,fn);
        JSObjectSetProperty(ctx,JSContextGetGlobalObject(ctx),name,value,kJSPropertyAttributeReadOnly,nullptr);
        JSStringRelease(name);
    };
    add("nativeTrackPeak",maximum);
    add("nativeTrackCables",cables);
    add("nativeTrackLamps",lamps);
    add("nativeTrackPlot",plot);
}
}
}
