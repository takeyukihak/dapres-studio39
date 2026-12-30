#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
node Derived/Rack/tests/routes.mjs
xcrun clang++ -std=c++17 -O2 -I Rack/native Rack/tests/duplicates.cpp -framework JavaScriptCore -o build/voices
node Derived/Rack/tests/fixtures.mjs | build/voices Derived/Resources
