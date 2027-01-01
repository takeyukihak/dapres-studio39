#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
export CMAKE_BUILD_PARALLEL_LEVEL=3
export RUNNER_TEMP="${RUNNER_TEMP:-${TMPDIR:-/tmp}/studio-rack}"
mkdir -p "$RUNNER_TEMP"
npm install --no-fund --no-audit --ignore-scripts --include=optional --prefix "$RUNNER_TEMP/tools" esbuild@0.28.2
export ESBUILD="$RUNNER_TEMP/tools/node_modules/.bin/esbuild"
test "$("$ESBUILD" --version)" = "0.28.2"
python3 Rack/kit/prepare.py
python3 Rack/kit/probe.py
cmake -S Derived/Native -B build -DCMAKE_BUILD_TYPE=Release -DCMAKE_OSX_ARCHITECTURES="arm64;x86_64" -DCMAKE_OSX_DEPLOYMENT_TARGET=12.0 -DDAPRES_CLASSIC=OFF -DCMAKE_CXX_FLAGS_RELEASE="-O1 -DNDEBUG -g0" -DCMAKE_OBJCXX_FLAGS_RELEASE="-O1 -DNDEBUG -g0" -DCMAKE_C_FLAGS_RELEASE="-O2 -DNDEBUG -g0"
