#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
npm install --no-fund --no-audit --prefix "$RUNNER_TEMP/tools" esbuild@0.28.2
export ESBUILD="$RUNNER_TEMP/tools/node_modules/.bin/esbuild"
python3 Rack/kit/prepare.py
node Derived/Rack/tests/live.mjs
xcrun clang++ -std=c++17 -O2 -I Rack/native Rack/tests/live.cpp -framework JavaScriptCore -o "$RUNNER_TEMP/live"
uname -m
"$RUNNER_TEMP/live" Derived/Resources 127
"$RUNNER_TEMP/live" Derived/Resources 512 test-29.json
"$RUNNER_TEMP/live" Derived/Resources 1024 test-32.json
