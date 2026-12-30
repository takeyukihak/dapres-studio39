#!/bin/bash
set -eu
build=${1:?Provide a configured Release CMake build directory}
tests=(EngineTests ClassicTests StudioTests InputTests StudioWrapperTests)
cmake --build "$build" --config Release --target "${tests[@]}" --parallel "${DAPRES_JOBS:-2}"
for t in "${tests[@]}"; do
  bin="$build/$t"
  if [[ ! -x "$bin" ]]; then bin="$build/Release/$t"; fi
  "$bin"
done
