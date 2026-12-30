#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
node Derived/Rack/tests/dsp.mjs
node Derived/Rack/tests/single.mjs
xcrun clang++ -std=c++17 -O2 -I Rack/native Rack/tests/stream.cpp -framework JavaScriptCore -o build/stream
build/stream Derived/Resources
cmake --build build --target RackFormats --parallel 3
python3 Rack/kit/package.py rack
python3 Rack/kit/installer.py rack
