#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
cmake --build build --target RackChecks --parallel 3
build/Rack_meters
build/Rack_stream Derived/Resources
node Derived/Rack/tests/routes.mjs
node Derived/Rack/tests/demand.mjs Derived/Resources/core.js
node Derived/Rack/tests/fixtures.mjs | build/Rack_duplicates Derived/Resources
node Derived/Rack/tests/live.mjs
build/Rack_parallel Derived/Resources test-29-active.json test-split-*.json test-29-linked.json test-32.json test-midi.json
bash Rack/kit/live.sh
