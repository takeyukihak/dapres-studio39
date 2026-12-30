#include "wasm-rt-impl.h"
#include "wasm-rt-exceptions.h"
extern "C" __attribute__((visibility("default"))) int probe(){return wasm_rt_impl_try();}
