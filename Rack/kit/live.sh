#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
node Derived/Rack/tests/live.mjs
uname -m
status=0
build/Rack_live Derived/Resources 127 || status=1
build/Rack_live Derived/Resources 512 test-29.json || status=1
build/Rack_live Derived/Resources 1024 test-29-linked.json || status=1
build/Rack_live Derived/Resources 1024 test-32.json || status=1
build/Rack_live Derived/Resources 512 test-midi.json 48000 gestures || status=1
build/Rack_live Derived/Resources 8192 test-midi.json 44100 || status=1
build/Rack_live Derived/Resources 1024 test-29-active.json || status=1
build/Rack_live Derived/Resources 1024 test-29-active.json 96000 || status=1
exit "$status"
