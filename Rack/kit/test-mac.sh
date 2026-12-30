#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
export CMAKE_BUILD_PARALLEL_LEVEL=3
npm install --no-fund --no-audit --prefix "$RUNNER_TEMP/tools" esbuild@0.28.2
export ESBUILD="$RUNNER_TEMP/tools/node_modules/.bin/esbuild"
python3 Rack/kit/prepare.py
node Derived/Rack/tests/dsp.mjs
xcrun clang++ -std=c++17 -O2 -I Rack/native Rack/tests/stream.cpp -framework JavaScriptCore -o "$RUNNER_TEMP/stream"
"$RUNNER_TEMP/stream" Derived/Resources
cmake -S Derived/Native -B build -DCMAKE_BUILD_TYPE=Release -DCMAKE_OSX_ARCHITECTURES="arm64;x86_64" -DCMAKE_OSX_DEPLOYMENT_TARGET=12.0 -DDAPRES_CLASSIC=OFF -DCMAKE_CXX_FLAGS_RELEASE="-O1 -DNDEBUG -g0" -DCMAKE_OBJCXX_FLAGS_RELEASE="-O1 -DNDEBUG -g0" -DCMAKE_C_FLAGS_RELEASE="-O2 -DNDEBUG -g0"
cmake --build build --target RackFormats --parallel 3
python3 Rack/kit/package.py rack
