// SPDX-License-Identifier: AGPL-3.0-only
#include "wasm-rt.h"
#include <sys/mman.h>
#if !WASM_RT_STACK_DEPTH_COUNT || !WASM_RT_MEMCHECK_BOUNDS_CHECK || WASM_RT_INSTALL_SIGNAL_HANDLER || WASM_RT_USE_MMAP
#error Rack requires explicit bounds checks and no guard-page runtime
#endif
// bindings.py rejects modules with memory growth. Map only the requested
// bytes. Each processor gets private, zero-filled, non-executable memory
// without clearing the 16 MiB of unused stack pages of a recycled allocation.
void wasm_rt_allocate_memory(wasm_rt_memory_t* m,uint64_t pages,uint64_t limit,
                             bool is64,uint32_t page_size){
    if(!pages||!page_size||pages>(64ull*1024*1024)/page_size)
        wasm_rt_trap(WASM_RT_TRAP_OOB);
    size_t bytes=(size_t)pages*page_size;
    void* p=mmap(NULL,bytes,PROT_READ|PROT_WRITE,MAP_PRIVATE|MAP_ANON,-1,0);
    if(p==MAP_FAILED)wasm_rt_trap(WASM_RT_TRAP_OOB);
    m->data=p;m->data_end=m->data+bytes;
    m->size=bytes;m->page_size=page_size;m->pages=pages;
    m->max_pages=limit;m->is64=is64;
}
void wasm_rt_free_memory(wasm_rt_memory_t* m){
    if(m->data)munmap(m->data,(size_t)m->size);
    m->data=m->data_end=NULL;m->size=m->pages=0;
}
