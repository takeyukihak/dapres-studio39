// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <JavaScriptCore/JavaScript.h>
#include <JavaScriptCore/JSTypedArray.h>
#include <algorithm>
#include <cmath>
#include <array>
#include <memory>

namespace rack {
namespace meters {
// The monitor is written once per completed 48-frame DSP block. Every
// instrument owns a separate bank. history[2] is the previous played sample.
// history[3] requests peak (1) or full (2) observations on rounded outputs.
// Zero defers measurement until after the MIDI envelope, if present.
struct Bank {
    std::array<double,48> mixL{},mixR{};
    std::array<float,96> inputL{},inputR{};
    std::array<float,48> left{},right{};
    std::array<double,7> stats{};
    std::array<double,4> history{};
    std::array<float,4> levels{};

    bool monitor(){
        return history[3]==1?render<true>():render<false>();
    }
    template<bool measurePeak> bool render(){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        double dcL=history[0],dcR=history[1],pl=0,pr=0;
        float u=0,v=0,leftPeak=0,rightPeak=0;
        for(int j=0;j<48;j++){
            const double x=mixL[j],y=mixR[j];
            if(!std::isfinite(x+y))return false;
            pl=std::max(pl,std::abs(x));pr=std::max(pr,std::abs(y));
            u=std::max(u,std::abs(inputL[j]));v=std::max(v,std::abs(inputR[j]));
            dcL+=.0013*(x-dcL);dcR+=.0013*(y-dcR);
            const double a=x-dcL,b=y-dcR;
            const float sample=a==0?float(a):float(.58*std::tanh(.66*a));
            left[j]=sample;
            right[j]=b==0?float(b):a==b?sample:float(.58*std::tanh(.66*b));
            if constexpr(measurePeak){
                leftPeak=std::max(leftPeak,std::abs(left[j]));
                rightPeak=std::max(rightPeak,std::abs(right[j]));
            }
        }
        history[0]=dcL;history[1]=dcR;
        levels[0]=float(pl);levels[1]=float(pr);levels[2]=u;levels[3]=v;
        if constexpr(measurePeak){
            stats[0]=leftPeak;stats[1]=rightPeak;
        }else if(history[3]==2)scan();
        return true;
    }
    void scan(){
#if defined(__clang__)
#pragma clang fp contract(off)
#endif
        double last=history[2],pl=0,pr=0,aa=0,bb=0,ab=0,dd=0,z=0;
        for(int j=0;j<48;j++){
            const double x=left[j],y=right[j],dx=x-last;
            aa+=x*x;bb+=y*y;ab+=x*y;dd+=dx*dx;
            pl=std::max(pl,std::abs(x));pr=std::max(pr,std::abs(y));
            if(last<=0&&x>0)++z;
            last=x;
        }
        stats[0]=pl;stats[1]=pr;stats[2]=aa;stats[3]=bb;stats[4]=ab;stats[5]=dd;stats[6]=z;
    }
};

using Owner=std::shared_ptr<Bank>;
struct Callback { Owner bank; bool scan; };
inline void releaseBuffer(void*,void* ref){delete static_cast<Owner*>(ref);}
inline void releaseCallback(JSObjectRef fn){delete static_cast<Callback*>(JSObjectGetPrivate(fn));}
inline JSValueRef invoke(JSContextRef ctx,JSObjectRef fn,JSObjectRef,size_t,const JSValueRef[],JSValueRef*){
    const auto* call=static_cast<Callback*>(JSObjectGetPrivate(fn));
    if(!call)return JSValueMakeBoolean(ctx,false);
    if(!call->scan)return JSValueMakeBoolean(ctx,call->bank->monitor());
    call->bank->scan();
    return JSValueMakeUndefined(ctx);
}
struct CallbackClass {
    JSClassRef cls;
    CallbackClass(){
        JSClassDefinition def=kJSClassDefinitionEmpty;
        def.attributes=kJSClassAttributeNoAutomaticPrototype;
        def.callAsFunction=invoke;def.finalize=releaseCallback;
        cls=JSClassCreate(&def);
    }
    ~CallbackClass(){JSClassRelease(cls);}
};
inline bool set(JSContextRef ctx,JSObjectRef obj,const char* key,JSValueRef value,JSValueRef* err){
    if(!value||*err)return false;
    auto name=JSStringCreateWithUTF8CString(key);
    JSObjectSetProperty(ctx,obj,name,value,kJSPropertyAttributeReadOnly|kJSPropertyAttributeDontDelete,err);
    JSStringRelease(name);
    return !*err;
}
// Never cache JavaScriptCore's temporary typed-array pointers. Native memory
// remains valid independently for each JS view and each retained callback.
template<typename T,size_t N>
inline bool expose(JSContextRef ctx,JSObjectRef obj,const char* key,const Owner& bank,
                   std::array<T,N>& values,JSValueRef* err){
    auto type=sizeof(T)==sizeof(float)?kJSTypedArrayTypeFloat32Array:kJSTypedArrayTypeFloat64Array;
    auto array=JSObjectMakeTypedArrayWithBytesNoCopy(ctx,type,values.data(),N*sizeof(T),releaseBuffer,new Owner(bank),err);
    return set(ctx,obj,key,array,err);
}
inline JSValueRef make(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t,const JSValueRef[],JSValueRef* exception){
    JSValueRef error=nullptr;
    auto err=exception?exception:&error;
    try {
        const auto b=std::make_shared<Bank>();
        auto obj=JSObjectMake(ctx,nullptr,nullptr);
        if(!obj||
           !expose(ctx,obj,"left",b,b->left,err)||!expose(ctx,obj,"right",b,b->right,err)||
           !expose(ctx,obj,"mixL",b,b->mixL,err)||!expose(ctx,obj,"mixR",b,b->mixR,err)||
           !expose(ctx,obj,"inputL",b,b->inputL,err)||!expose(ctx,obj,"inputR",b,b->inputR,err)||
           !expose(ctx,obj,"levels",b,b->levels,err)||!expose(ctx,obj,"stats",b,b->stats,err)||
           !expose(ctx,obj,"history",b,b->history,err))return JSValueMakeNull(ctx);
        const CallbackClass type;
        auto monitor=JSObjectMake(ctx,type.cls,new Callback{b,false});
        auto scan=JSObjectMake(ctx,type.cls,new Callback{b,true});
        if(!set(ctx,obj,"monitor",monitor,err)||!set(ctx,obj,"scan",scan,err))return JSValueMakeNull(ctx);
        return obj;
    }catch(...){return JSValueMakeNull(ctx);}
}
inline void install(JSGlobalContextRef ctx){
    auto name=JSStringCreateWithUTF8CString("nativeMeterBank");
    auto value=JSObjectMakeFunctionWithCallback(ctx,name,make);
    JSObjectSetProperty(ctx,JSContextGetGlobalObject(ctx),name,value,kJSPropertyAttributeReadOnly,nullptr);
    JSStringRelease(name);
}
}
}
