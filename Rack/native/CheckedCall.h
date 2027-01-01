// SPDX-License-Identifier: AGPL-3.0-only
#pragma once
#include "rt/wasm-rt-impl.h"
#include "rt/wasm-rt-exceptions.h"
#if !WASM_RT_STACK_DEPTH_COUNT || !WASM_RT_MEMCHECK_BOUNDS_CHECK || WASM_RT_INSTALL_SIGNAL_HANDLER || WASM_RT_USE_MMAP
#error Rack requires checked memory, explicit stack checks and synchronous traps.
#endif
// These fixed-memory processors have no signal handler and cannot change
// a thread's signal mask. Retain the runtime's checked jump, unwind target
// and stack recovery, without querying that mask for every DSP operation.
// The jump must live in the caller's stack frame.
#define RACK_DSP_TRY()                                                        \
  (WASM_RT_SAVE_STACK_DEPTH(), wasm_rt_set_unwind_target(&g_wasm_rt_jmp_buf), \
   WASM_RT_SETJMP_EXN(g_wasm_rt_jmp_buf))
