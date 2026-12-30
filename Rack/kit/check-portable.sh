#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
# Standalone verification of the audio worker, without a DAW or audio driver.
set -euo pipefail
root="$PWD"
host="$root/Derived/Native/host"
inc=(-I"$host/rt" -I"$host/gen" -DWASM_RT_USE_MMAP=0 -O3 -DNDEBUG)
mkdir -p build/portable
(
    cd build/portable
    rm -f wasm-rt-mem-impl.o ../libRackKernels.a
    printf '%s\n' "$host"/rt/wasm-rt-{,exceptions-}impl.c "$root"/Rack/native/Memory.c "$host"/gen/*.c |
        grep -v '/gen/alt' |
        xargs -n1 -P3 cc -std=gnu11 -fwrapv -fno-strict-aliasing "${inc[@]}" \
            -Dwasm_rt_allocate_memory=rack_allocate_memory -Dwasm_rt_free_memory=rack_free_memory -c
    ar rcs ../libRackKernels.a ./*.o
)
read -ra cflags <<< "$(pkg-config --cflags javascriptcoregtk-4.1)"
read -ra libs <<< "$(pkg-config --libs javascriptcoregtk-4.1)"
cxx=(c++ -std=c++17 -ffp-contract=off -DRACK_NATIVE_DSP=1 -I"$host" -IRack/native "${inc[@]}" "${cflags[@]}")
"${cxx[@]}" -c "$host/MacBindings.cpp" -o build/portable-bindings.o
for test in stream duplicates parallel live meters; do
    "${cxx[@]}" Rack/tests/"$test".cpp build/portable-bindings.o build/libRackKernels.a "${libs[@]}" -lm -pthread -o build/Rack_"$test"
done
build/Rack_meters
build/Rack_stream Derived/Resources
node Derived/Rack/tests/live.mjs
build/Rack_parallel Derived/Resources test-29-active.json test-split-*.json test-29-linked.json test-32.json test-midi.json
node Derived/Rack/tests/fixtures.mjs | build/Rack_duplicates Derived/Resources
bash Rack/kit/live.sh
