#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
node Derived/Rack/tests/dsp.mjs
node Derived/Rack/tests/feedback.mjs
node Derived/Rack/tests/din-edits.mjs
node Derived/Rack/tests/single.mjs
cmake --build build --target RackFormats --parallel 3
python3 Rack/kit/package.py rack
python3 Rack/kit/installer.py rack
