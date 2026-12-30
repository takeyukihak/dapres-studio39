# SPDX-License-Identifier: AGPL-3.0-only
"""Generate typed C++ exports for the 17 built-in rack processors."""
from pathlib import Path
import re
import subprocess

base = Path("Derived/Native/host")
gen = base / "gen"
if not (gen / "clouds.h").exists():
    # Rebuild the original Clouds module omitted by host/generate.py.
    # WABT 1.0.36 uses a four-argument allocator. The included runtime
    # additionally specifies the standard WebAssembly page size.
    c = gen / "clouds.c"
    subprocess.run(["wasm2c", "Derived/Rack/web/studio/clouds.wasm", "-n", "clouds", "-o", c],check=True)
    code = c.read_text()
    code = code.replace("wasm_rt_allocate_memory(&instance->w2c_memory, 262, 65536, 0);",
                        "wasm_rt_allocate_memory(&instance->w2c_memory, 262, 65536, 0, 65536);")
    c.write_text(code.replace("va_arg(args, wasm_rt_type_t)", "va_arg(args, int)"))

# Same generated declarations used by host/dispatch.py. Alternate firmware
# images are separate products and cannot be loaded by a rack patch.
modules = "beads braids branches clouds core edges elements frames grids peaks plaits stages streams tides tides2 warps yarns".split()
includes, methods, factories, calls = [], [], [], []
for key in modules:
    h = (gen / (key + ".h")).read_text()
    code = (gen / (key + ".c")).read_text()
    if "wasm_rt_grow_memory(" in code or "wasm_rt_grow_memory_shared(" in code:
        raise ValueError("Rack requires fixed-size memory: " + key)
    offsets = re.findall(r"LOAD_DATA\(instance->w2c_memory, (\d+)u, ",code)
    if (not offsets or len(offsets) != code.count("LOAD_DATA(instance->w2c_memory")
            or min(map(int, offsets)) < 16777216 or "instance->w2c_g0 = 16777216u;" not in code):
        raise ValueError("Unexpected initial stack layout: " + key)
    includes.append(f'#include "gen/{key}.h"')
    unit = "w2c_" + key
    declarations = re.findall(r"/\* export: '(\w+)' \*/\n(void|u32|f32) (w2c_\w+)\(w2c_\w+\*([^)]*)\);",h)
    if not declarations or len(declarations) + 1 != h.count("/* export: "):
        raise ValueError("Unrecognized DSP declaration: " + key)
    start = len(methods)
    for name,ret,fn,args in declarations:
        types = args.split(", ")[1:]
        if len(types)>32 or set(types)-{"f32","u32"} or not fn.startswith(unit + "_"):
            raise ValueError("Unsupported DSP signature: " + fn)
        mask = sum(1 << i for i,t in enumerate(types) if t == "u32")
        index = len(methods)
        methods.append(f'    {{"{name}", {len(types)}, {mask}u}},')
        operands = "".join(f", a[{i}].{'u' if t == 'u32' else 'f'}" for i,t in enumerate(types))
        call = f"{fn}(static_cast<{unit}*>(ptr){operands})"
        result = {"void": f"{call}; return JSValueMakeUndefined(ctx);",
                  "u32": f"return fromWord(ctx, {call});",
                  "f32": f"return JSValueMakeNumber(ctx, {call});"}[ret]
        calls.append(f"        case {index}: {result}")
    factories.append(f'''    if (JSStringIsEqualToUTF8CString(key, "{key}.wasm"))
        return create<{unit}, wasm2c_{key}_instantiate, wasm2c_{key}_free, {unit}_memory>(ctx, {start}, {len(methods)}, error);''')

template = r'''// SPDX-License-Identifier: AGPL-3.0-only
// Generated from the fixed-memory DSP declarations by kit/bindings.py.
#include "Bindings.h"
#include <JavaScriptCore/JSTypedArray.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <limits>
#include <memory>
#include <stdexcept>
#include <sys/mman.h>
#include <unistd.h>
#ifndef WASM_RT_USE_MMAP
 #define WASM_RT_USE_MMAP 0
#endif
#if WASM_RT_USE_MMAP
 #error This translation unit must use the same checked memory as studio_host
#endif
#include "rt/wasm-rt-impl.h"
#include "rt/wasm-rt-exceptions.h"
@HEADERS@
namespace rack {
namespace {
struct Method {const char* name; unsigned argc; uint32_t integers;};
constexpr Method methods[] = {
@METHODS@
};
union Number { u32 u; f32 f; };
using Owner = std::shared_ptr<void>;
struct Function {Owner instance; unsigned method;};
struct Name {
    JSStringRef text;
    explicit Name(const char* s) : text(JSStringCreateWithUTF8CString(s)) {}
    ~Name(){ JSStringRelease(text); }
};
JSValueRef fail(JSContextRef ctx, JSValueRef* error, const char* message){
    if(error && !*error)*error=JSValueMakeString(ctx,Name(message).text);
    return JSValueMakeUndefined(ctx);
}
bool set(JSContextRef ctx, JSObjectRef obj, const char* name, JSValueRef value, JSValueRef* error){
    JSObjectSetProperty(ctx,obj,Name(name).text,value,
        kJSPropertyAttributeReadOnly | kJSPropertyAttributeDontDelete,error);
    return !*error;
}
u32 word(double x){
    if(!std::isfinite(x))return 0;
    if(x < -4294967296. || x > 4294967296.)x=std::fmod(x,4294967296.);
    return static_cast<u32>(static_cast<int64_t>(x));
}
JSValueRef fromWord(JSContextRef ctx,u32 value){
    return JSValueMakeNumber(ctx,value>2147483647u ? double(value)-4294967296. : double(value));
}
JSValueRef invoke(JSContextRef ctx,JSObjectRef fn,JSObjectRef,size_t count,
                  const JSValueRef argv[],JSValueRef* error){
    auto* f=static_cast<Function*>(JSObjectGetPrivate(fn));
    if(!f || f->method>=sizeof(methods)/sizeof(*methods))return fail(ctx,error,"Invalid DSP export");
    const auto& method=methods[f->method];
    Number a[32];
    for(unsigned i=0;i<method.argc;++i){
        const double n=i<count ? JSValueToNumber(ctx,argv[i],error) : std::numeric_limits<double>::quiet_NaN();
        if(error && *error)return JSValueMakeUndefined(ctx);
        if(method.integers & (uint32_t(1)<<i))a[i].u=word(n);
        else a[i].f=static_cast<f32>(n);
    }
    auto* ptr=f->instance.get();
    if(wasm_rt_impl_try())return fail(ctx,error,"Trapped DSP call");
    switch(f->method){
@CALLS@
    }
    return fail(ctx,error,"Unknown DSP export");
}
// A JS function may outlive its exports object. A Float32Array may outlive
// both. Every callable and the buffer retain the native unit independently.
void disposeFunction(JSObjectRef f){delete static_cast<Function*>(JSObjectGetPrivate(f));}
void disposeBuffer(void*,void* context){delete static_cast<Owner*>(context);}
struct CallableClass {
    JSClassRef cls;
    CallableClass(){
        auto d=kJSClassDefinitionEmpty;
        d.callAsFunction=invoke;
        d.finalize=disposeFunction;
        cls=JSClassCreate(&d);
    }
    ~CallableClass(){JSClassRelease(cls);}
};
template<typename T, void (*Init)(T*), void (*Free)(T*), wasm_rt_memory_t* (*Memory)(T*)>
JSValueRef create(JSContextRef ctx,unsigned first,unsigned end,JSValueRef* error){
    std::shared_ptr<T> instance(new T{},[](T* p){ Free(p); delete p; });
    if(wasm_rt_impl_try())return fail(ctx,error,"DSP initialization failed");
    Init(instance.get());
    auto* m=Memory(instance.get());
    if(!m || !m->data || !m->size || m->size>64ull*1024*1024 || m->size%sizeof(float))
        return fail(ctx,error,"Invalid DSP buffer");
    // Every generated instance starts with an empty 16 MiB stack before
    // the first data segment. calloc can physically clear every recycled
    // page on a patch recall. Return only full, initially zero stack pages
    // to the OS, without changing allocator policy for the host application.
    constexpr size_t stack=16777216;
    const long page=sysconf(_SC_PAGESIZE);
    if(page>0 && m->size>=stack){
        auto n=static_cast<uintptr_t>(page), addr=reinterpret_cast<uintptr_t>(m->data);
        auto lo=(addr+n-1)/n*n, hi=(addr+stack)/n*n;
        if(hi>lo)(void)madvise(reinterpret_cast<void*>(lo),size_t(hi-lo),MADV_DONTNEED);
    }
    auto buffer=JSObjectMakeArrayBufferWithBytesNoCopy(ctx,m->data,size_t(m->size),
                  disposeBuffer,new Owner(instance),error);
    if(!buffer || *error)return fail(ctx,error,"Cannot expose DSP buffer");
    auto obj=JSObjectMake(ctx,nullptr,nullptr);
    auto mem=JSObjectMake(ctx,nullptr,nullptr);
    if(!set(ctx,mem,"buffer",buffer,error) || !set(ctx,obj,"memory",mem,error))
        return JSValueMakeUndefined(ctx);
    CallableClass type;
    for(unsigned i=first;i<end;i++){
        auto fn=JSObjectMake(ctx,type.cls,new Function{instance,i});
        if(!set(ctx,obj,methods[i].name,fn,error))return JSValueMakeUndefined(ctx);
    }
    return obj;
}
JSValueRef build(JSContextRef ctx,JSStringRef key,JSValueRef* error){
@FACTORIES@
    return JSValueMakeNull(ctx);
}
JSValueRef load(JSContextRef ctx,JSObjectRef,JSObjectRef,size_t count,
                const JSValueRef argv[],JSValueRef* exception){
    JSValueRef local=nullptr;
    auto error=exception ? exception : &local;
    if(count!=1 || !JSValueIsString(ctx,argv[0]))return fail(ctx,error,"Expected one DSP filename");
    auto key=JSValueToStringCopy(ctx,argv[0],error);
    if(!key)return JSValueMakeUndefined(ctx);
    JSValueRef value;
    try{ value=build(ctx,key,error); }
    catch(...){ value=fail(ctx,error,"Cannot allocate DSP instance"); }
    JSStringRelease(key);
    return value;
}
}
void installBindings(JSGlobalContextRef ctx){
    wasm_rt_init();
    auto fn=JSObjectMakeFunctionWithCallback(ctx,Name("nativeDsp").text,load);
    JSValueRef error=nullptr;
    if(!set(ctx,JSContextGetGlobalObject(ctx),"nativeDsp",fn,&error))
        throw std::runtime_error("Cannot install instrument bindings");
}
}
'''
for key,lines in (("HEADERS",includes),("METHODS",methods),("FACTORIES",factories),("CALLS",calls)):
    template=template.replace("@"+key+"@","\n".join(lines))
(base/"MacBindings.cpp").write_text(template)
print(f"Rack: {len(modules)} native DSP modules, {len(methods)} exports")
