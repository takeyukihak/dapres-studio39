#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
cmake --build build --target RackChecks --parallel 3
build/Rack_stream Derived/Resources
node Derived/Rack/tests/routes.mjs
node Derived/Rack/tests/demand.mjs Derived/Resources/core.js
node Derived/Rack/tests/fixtures.mjs | build/Rack_duplicates Derived/Resources
node Derived/Rack/tests/live.mjs
uname -m
build/Rack_live Derived/Resources 127
build/Rack_live Derived/Resources 512 test-29.json
build/Rack_live Derived/Resources 1024 test-29-linked.json
build/Rack_live Derived/Resources 1024 test-32.json
