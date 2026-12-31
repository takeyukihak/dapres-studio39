// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <JavaScriptCore/JavaScript.h>
#include <JavaScriptCore/JSTypedArray.h>
#include "Meters.h"
#include "Routes.h"
#include "Circuit.h"
#include "Sources.h"
#include "Exciter.h"
#include "Tracking.h"
#if defined(RACK_NATIVE_DSP)
#include "Bindings.h"
#endif
#if __has_include("Harmonics.h")
#include "Harmonics.h"
#endif
#include <fstream>
#include <vector>
#include <array>
#include <string>
#include <cstring>
#include <stdexcept>
#include <memory>
#include <algorithm>
#include <cmath>
namespace rack {
struct JSName {
    JSStringRef ref;
    explicit JSName(const std::string& x) : ref(JSStringCreateWithUTF8CString(x.c_str())) {}
    ~JSName(){JSStringRelease(ref);}
    operator JSStringRef() const{return ref;}
};
struct Machine {
    static constexpr int channels=2, block=48, maxMessages=64;
    static constexpr int dataSize=99+maxMessages*3+2;
    std::array<float,dataSize> io{};
    const std::string root;
    JSGlobalContextRef ctx=nullptr;
    JSObjectRef checkEditFn=nullptr;
    JSObjectRef startFn=nullptr,primeFn=nullptr,patchFn=nullptr,frameFn=nullptr,processFn=nullptr,resetFn=nullptr;
    static std::string read(const std::string& file){
        std::ifstream in(file,std::ios::binary|std::ios::ate);
        if(!in||in.tellg()<=0||in.tellg()>32000000)throw std::runtime_error("Missing or invalid instrument resources");
        std::string s((size_t)in.tellg(),'\0');
        in.seekg(0);
        if(!in.read(s.data(),s.size()))throw std::runtime_error("Could not read instrument data");
        return s;
    }
    static std::string utf8(JSContextRef c,JSValueRef v){
        auto r=JSValueToStringCopy(c,v,nullptr);
        if(!r)return {};
        std::string s(JSStringGetMaximumUTF8CStringSize(r),0);
        auto bytes=JSStringGetUTF8CString(r,s.data(),s.size());
        JSStringRelease(r);s.resize(bytes?bytes-1:0);return s;
    }
    static void release(void* b,void*){delete[] static_cast<char*>(b);}
    static JSValueRef wasm(JSContextRef c,JSObjectRef fn,JSObjectRef,size_t count,const JSValueRef args[],JSValueRef* error){
        try{
            auto self=static_cast<Machine*>(JSObjectGetPrivate(fn));
            if(!self||count!=1)throw std::runtime_error("Missing model");
            auto name=utf8(c,args[0]);
            if(name.size()>60||name.size()<6||name.substr(name.size()-5)!=".wasm"||
               name.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-.",0)!=std::string::npos||name.find("..")!=std::string::npos)
                throw std::runtime_error("Invalid model");
            auto data=read(self->root+"/wasm/"+name);auto mem=new char[data.size()];
            std::memcpy(mem,data.data(),data.size());
            return JSObjectMakeArrayBufferWithBytesNoCopy(c,mem,data.size(),release,nullptr,error);
        }catch(...){
            if(error)*error=JSValueMakeString(c,JSName("Instrument data unavailable"));
            return JSValueMakeUndefined(c);
        }
    }
    void check(JSValueRef e){if(e)throw std::runtime_error(utf8(ctx,e).substr(0,320));}
    explicit Machine(std::string dir):root(std::move(dir)){}
    Machine(const Machine&)=delete;Machine& operator=(const Machine&)=delete;
    ~Machine(){if(ctx)JSGlobalContextRelease(ctx);}
    std::string open(){
        auto src=read(root+"/core.js");
        // A plug-in host may not link the runtime itself. The legacy
        // constructor can then serialize every lane on a single VM lock.
        // Each lane must be able to run while another waits for voltages.
        ctx=JSGlobalContextCreateInGroup(nullptr,nullptr);
        if(!ctx)throw std::runtime_error("Unable to start the audio engine");
        auto g=JSContextGetGlobalObject(ctx); JSValueRef exc=nullptr;
        JSClassDefinition def=kJSClassDefinitionEmpty;
        def.callAsFunction=wasm;
        auto cls=JSClassCreate(&def);auto fn=JSObjectMake(ctx,cls,this);JSClassRelease(cls);
        JSObjectSetProperty(ctx,g,JSName("loadWasm"),fn,kJSPropertyAttributeReadOnly,&exc);check(exc);
        auto arr=JSObjectMakeTypedArrayWithBytesNoCopy(ctx,kJSTypedArrayTypeFloat32Array,io.data(),io.size()*sizeof(float),[](void*,void*){},nullptr,&exc);check(exc);
        JSObjectSetProperty(ctx,g,JSName("audioIO"),arr,kJSPropertyAttributeReadOnly,&exc);check(exc);
        meters::install(ctx);
        routes::install(ctx);
        circuits::install(ctx);
        sources::install(ctx);
        exciter::install(ctx);
        tracking::install(ctx);
        #if defined(RACK_NATIVE_DSP)
        installBindings(ctx);
        #endif
        #if __has_include("Harmonics.h")
        installHarmonics(ctx);
        #endif
        JSEvaluateScript(ctx,JSName(src),nullptr,JSName("core.js"),1,&exc);check(exc);
        auto method=[&](const char* name){
            auto value=JSObjectGetProperty(ctx,g,JSName(name),&exc);check(exc);
            auto obj=JSValueToObject(ctx,value,&exc);check(exc);
            if(!obj||!JSObjectIsFunction(ctx,obj))throw std::runtime_error(std::string("Missing method ")+name);
            return obj;
        };
        startFn=method("rackStart");primeFn=method("rackPrime");patchFn=method("rackSet");frameFn=method("rackFrame");
        if(JSObjectHasProperty(ctx,g,JSName("rackCheck")))checkEditFn=method("rackCheck");
        processFn=method("rackRender");resetFn=method("rackReset");
        return utf8(ctx,call(startFn));
    }
    JSValueRef call(JSObjectRef fn,JSValueRef arg=nullptr){
        JSValueRef e=nullptr;
        auto v=JSObjectCallAsFunction(ctx,fn,nullptr,arg?1:0,arg?&arg:nullptr,&e);check(e);return v;
    }
    std::string patch(const std::string& p){return utf8(ctx,call(patchFn,JSValueMakeString(ctx,JSName(p))));}
    std::string frame(){return utf8(ctx,call(frameFn));}
    void reset(){call(resetFn);}
    void render(){call(processFn);}
};
}
