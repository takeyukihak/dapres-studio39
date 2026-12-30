#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
cmake --build build --target RackChecks --parallel 3
build/Rack_stream Derived/Resources
node Derived/Rack/tests/routes.mjs
node Derived/Rack/tests/demand.mjs Derived/Resources/core.js
node Derived/Rack/tests/fixtures.mjs | build/Rack_duplicates Derived/Resources
bash Rack/kit/live.sh
