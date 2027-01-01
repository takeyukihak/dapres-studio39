// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include <cstdint>
#include <cstring>
#include <stdexcept>
#include <vector>
#if !defined(WASM_RT_USE_MMAP) || WASM_RT_USE_MMAP
#error The rack uses a checked linear memory.
#endif
#include "CheckedCall.h"
#include "gen/core.h"
#include "gen/clouds.h"
#if !WASM_RT_STACK_DEPTH_COUNT || !WASM_RT_MEMCHECK_BOUNDS_CHECK || WASM_RT_INSTALL_SIGNAL_HANDLER
#error Direct processing requires explicit bounds and stack checks.
#endif

namespace rack::direct {
// Every instance owns one processor. Prepare all instances off the audio
// thread. The base address stays fixed for their entire lifetime.
template<class T, void (*Init)(T*), void (*Free)(T*)>
class Kernel {
    T state{};
    bool valid=false;
    std::vector<std::uint8_t> initial;
    std::uint32_t stackTop=0;
protected:
    Kernel(){
        wasm_rt_init();
        if(RACK_DSP_TRY()){
            Free(&state);
            throw std::runtime_error("Processor initialization failed");
        }
        Init(&state);
        auto& m=state.w2c_memory;
        if(!m.data || !m.size || m.size%sizeof(float) || m.size>64ull*1024*1024){
            Free(&state);
            throw std::runtime_error("Invalid processor memory");
        }
        mem=reinterpret_cast<float*>(m.data);
        valid=true;
    }
    ~Kernel(){Free(&state);}
    // The module's stack grows downwards. Retain its static storage and
    // heap above the stack for a reset without re-instantiation.
    void prepared(){
        auto& m=state.w2c_memory;
        stackTop=state.w2c_g0;
        if(!valid || stackTop>=m.size)throw std::runtime_error("Invalid initial state");
        // Acquire writable pages for the DSP state and the top stack
        // page now. A read from a shared zero page would simply postpone
        // its first private allocation until playback or a transport reset.
        constexpr unsigned stackPage=65536;
        auto* writable=static_cast<volatile std::uint8_t*>(m.data);
        const auto first=stackTop>=stackPage?stackTop-stackPage:0;
        for(std::size_t i=first;i<m.size;i+=4096)writable[i]=writable[i];
        initial.assign(m.data+stackTop,m.data+m.size);
    }
    template<class U> U* view(std::uint32_t byte,std::size_t count){
        auto& m=state.w2c_memory;
        if(byte%alignof(U) || byte>=m.size || (m.size-byte)/sizeof(U)<count)
            throw std::runtime_error("Invalid processor layout");
        return reinterpret_cast<U*>(m.data+byte);
    }
    unsigned index(std::uint32_t offset,unsigned count){
        view<float>(offset,count);
        return offset/sizeof(float);
    }
    template<class F> unsigned call(F f) noexcept {
        if(!valid)return 0;
        if(RACK_DSP_TRY()){valid=false;return 0;}
        return f(&state);
    }
    unsigned output(std::uint32_t byte,unsigned count) noexcept {
        const auto size=state.w2c_memory.size;
        if(byte%sizeof(float) || byte>=size || (size-byte)/sizeof(float)<count){
            valid=false;return 0;
        }
        return byte/sizeof(float);
    }
public:
    Kernel(const Kernel&)=delete;
    Kernel& operator=(const Kernel&)=delete;
    T* raw() noexcept {return &state;}
    float* mem=nullptr;
    unsigned controlPtr=0;
    bool good() const noexcept {return valid;}
    void reset() noexcept {
        state.w2c_g0=stackTop;
        std::memcpy(state.w2c_memory.data+stackTop,initial.data(),initial.size());
        valid=true;
    }
};
struct Core final: Kernel<w2c_core,wasm2c_core_instantiate,wasm2c_core_free> {
    unsigned jacks=0,outGates=0,bufferPtr=0;
    Core(){
        call([](auto* p){w2c_core_0x5Finitialize(p);return 0u;});
        jacks=index(call(w2c_core_jacks),16);
        outGates=index(call(w2c_core_gateOut),8);
        controlPtr=index(call(w2c_core_controls),28);
        bufferPtr=index(call(w2c_core_buffer),48);
        call([](auto* p){w2c_core_init(p,33);return 0u;});
        prepared();
    }
    unsigned noteInput() noexcept {return output(call(w2c_core_noteInput),1);}
    unsigned setScale(unsigned size,unsigned slot) noexcept {
        return call([=](auto* p){return w2c_core_setScale(p,size,slot);});
    }
    void clockRecording(unsigned flag) noexcept {
        call([=](auto* p){w2c_core_clockRecording(p,flag);return 0u;});
    }
    void clockReset(unsigned flag) noexcept {
        call([=](auto* p){w2c_core_clockReset(p,flag);return 0u;});
    }
    unsigned clockScan() noexcept {return call(w2c_core_clockScan);}
    unsigned clockPart(unsigned part,float rate,unsigned length,float bias,float deja,float spread,unsigned mode) noexcept {
        return output(call([=](auto* p){return w2c_core_clockPart(p,part,rate,length,bias,deja,spread,mode);}),48);
    }
    // The six consecutive clock calls share a trap boundary. Check every
    // returned span, and consume it before the next call reuses the buffer.
    template<class Copy> void clockFrame(float rate,unsigned length,float bias,float deja,
                                        float spread,unsigned mode,Copy copy) noexcept {
        call([&](auto* p) noexcept {
            for(unsigned j=0;j<48;j+=8){
                const auto first=output(w2c_core_clockblock(p,rate,length,bias,deja,spread,mode),48);
                if(!good())break;
                copy(j,first);
            }
            return 0u;
        });
    }
    unsigned render(float position,float structure,float brightness,float damping,float note,unsigned hit,unsigned mode) noexcept {
        return output(call([=](auto* p){return w2c_core_render(p,position,structure,brightness,damping,note,hit,mode);}),48);
    }
};
struct Clouds final: Kernel<w2c_clouds,wasm2c_clouds_instantiate,wasm2c_clouds_free> {
    unsigned inputPtr=0;
    float *pins=nullptr,*scan=nullptr,*state=nullptr,*grains=nullptr,*wave=nullptr;
    std::uint16_t *adc=nullptr,*trim=nullptr;
    std::uint8_t* memory=nullptr;
    Clouds(){
        call([](auto* p){w2c_clouds_0x5Finitialize(p);return 0u;});
        controlPtr=index(call(w2c_clouds_controls),28);
        inputPtr=index(call(w2c_clouds_init),192);
        pins=view<float>(call(w2c_clouds_cloudsPins),11);
        scan=view<float>(call(w2c_clouds_cloudsScan),11);
        trim=view<std::uint16_t>(call(w2c_clouds_cloudsTrim),12);
        adc=view<std::uint16_t>(call(w2c_clouds_cloudsAdc),10);
        state=view<float>(call(w2c_clouds_cloudsState),32);
        grains=view<float>(call(w2c_clouds_cloudsGrains),64*8);
        wave=view<float>(call(w2c_clouds_cloudsWave),512);
        memory=view<std::uint8_t>(call(w2c_clouds_cloudsMemory),130852);
        prepared();
    }
    unsigned run(float note,float position,float size,float density,float texture,unsigned mode,unsigned freeze,unsigned hit) noexcept {
        return output(call([=](auto* p){return w2c_clouds_run(p,note,position,size,density,texture,mode,freeze,hit);}),192);
    }
    unsigned save() noexcept {return call(w2c_clouds_cloudsSave);}
    int load(unsigned n,unsigned mode) noexcept {
        return static_cast<int>(call([=](auto* p){return w2c_clouds_cloudsLoad(p,n,mode);}));
    }
};
}
