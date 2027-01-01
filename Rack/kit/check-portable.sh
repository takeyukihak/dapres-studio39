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
    sources=()
    objects=()
    for module in beads braids branches clouds core edges elements frames grids peaks plaits stages streams tides tides2 warps yarns; do
        sources+=("$host/rack-$module.c")
        objects+=("rack-$module.o")
    done
    printf '%s\n' "$host"/rt/wasm-rt-{,exceptions-}impl.c "$root"/Rack/native/Memory.c "${sources[@]}" |
        xargs -n1 -P3 cc -std=gnu11 -fwrapv -fno-strict-aliasing "${inc[@]}" \
            -Dwasm_rt_allocate_memory=rack_allocate_memory -Dwasm_rt_free_memory=rack_free_memory -c
    ar rcs ../libRackKernels.a wasm-rt-impl.o wasm-rt-exceptions-impl.o Memory.o "${objects[@]}"
)
read -ra cflags <<< "$(pkg-config --cflags javascriptcoregtk-4.1)"
read -ra libs <<< "$(pkg-config --libs javascriptcoregtk-4.1)"
cxx=(c++ -std=c++17 -ffp-contract=off -DRACK_NATIVE_DSP=1 -I"$host" -IRack/native "${inc[@]}" "${cflags[@]}")
"${cxx[@]}" -c "$host/MacBindings.cpp" -o build/portable-bindings.o
direct=(direct_recall direct_commit direct_pause direct_controls direct_reset direct_boundary direct_handoff direct_listen direct_resume direct_idle direct_wiring direct_play direct_receiver export_listen direct_network export_transition recovery_playback recovery_bounds)
for test in stream duplicates parallel live meters starter127 "${direct[@]}"; do
    "${cxx[@]}" Rack/tests/"$test".cpp build/portable-bindings.o build/libRackKernels.a "${libs[@]}" -lm -pthread -o build/Rack_"$test"
done
build/Rack_meters
build/Rack_stream Derived/Resources
build/Rack_starter127 Derived/Resources
node Derived/Rack/tests/live.mjs
for test in "${direct[@]}"; do
    if [[ "$test" == export_transition || "$test" == recovery_playback ]];then
        build/Rack_"$test" Derived/Resources test-29-active.json
    else
        build/Rack_"$test" Derived/Resources
    fi
done
node Derived/Rack/tests/independent.mjs
build/Rack_parallel Derived/Resources test-29-active.json test-split-*.json test-29-linked.json test-32.json test-midi.json
node Derived/Rack/tests/fixtures.mjs | build/Rack_duplicates Derived/Resources
bash Rack/kit/live.sh
