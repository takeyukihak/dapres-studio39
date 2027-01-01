#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
cmake --build build --target RackChecks --parallel 3
build/Rack_meters
build/Rack_stream Derived/Resources
build/Rack_starter127 Derived/Resources
build/Rack_direct_recall Derived/Resources
build/Rack_direct_commit Derived/Resources
build/Rack_direct_pause Derived/Resources
build/Rack_direct_controls Derived/Resources
build/Rack_direct_reset Derived/Resources
build/Rack_direct_boundary Derived/Resources
build/Rack_direct_handoff Derived/Resources
build/Rack_direct_listen Derived/Resources
build/Rack_direct_history
build/Rack_direct_resume Derived/Resources
build/Rack_direct_idle Derived/Resources
build/Rack_direct_wiring Derived/Resources
build/Rack_direct_play Derived/Resources
build/Rack_direct_receiver Derived/Resources
build/Rack_direct_panels Derived/Resources
build/Rack_export_listen Derived/Resources
build/Rack_direct_network Derived/Resources
build/Rack_direct_views Derived/Resources test-29-active.json
build/Rack_deadline_coverage Derived/Resources test-29-active.json
build/Rack_knob_coverage Derived/Resources test-29-active.json 44100
build/Rack_knob_coverage Derived/Resources test-29-active.json 48000
build/Rack_knob_coverage Derived/Resources test-29-active.json 96000
build/Rack_direct_pitch
build/Rack_direct_circuits
node Derived/Rack/tests/live.mjs
build/Rack_direct_multi Derived/Resources test-29-active.json
build/Rack_direct_multi_onset Derived/Resources test-29-active.json
build/Rack_direct_multi_queue Derived/Resources test-29-active.json bend
build/Rack_direct_multi_queue Derived/Resources test-29-active.json cc
build/Rack_direct_multi_play Derived/Resources test-29-active.json 44100 all both
build/Rack_direct_multi_play Derived/Resources test-29-active.json 48000 all both
build/Rack_direct_multi_play Derived/Resources test-29-active.json 96000 all both
build/Rack_export_transition Derived/Resources test-29-active.json
node Derived/Rack/tests/routes.mjs
build/Rack_recovery_bounds
build/Rack_recovery_playback Derived/Resources test-29-active.json
node Derived/Rack/tests/demand.mjs Derived/Resources/core.js
node Derived/Rack/tests/fixtures.mjs | build/Rack_duplicates Derived/Resources
node Derived/Rack/tests/independent.mjs
build/Rack_parallel Derived/Resources test-29-active.json test-split-*.json test-29-linked.json test-32.json test-midi.json
status=0
build/Rack_pace_controls Derived/Resources test-29-active.json 48000 1024 || status=1
bash Rack/kit/live.sh
exit "$status"
