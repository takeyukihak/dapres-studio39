#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
status=0
ln -sfn "$PWD/Derived/Resources" build/Resources
if [ "$1" = rack ]; then
   # Use the same absolute host deadlines for every real-time pass.
   export RACK_HOST_CLOCK=1
   cmake --build build --target View_StudioRack --parallel 3 && build/View_StudioRack || status=1
   cmake --build build --target DapresProbe Rack_recall --parallel 3
   units=("$PWD"/Packages/Studio-Rack/*)
   if [[ "${HOSTED_TEST_MACHINE:-}" = github-hosted && "${GITHUB_ACTIONS:-}" = true ]]; then
       units=("/Library/Audio/Plug-Ins/Components/Studio Rack.component" "/Library/Audio/Plug-Ins/VST3/Studio Rack.vst3")
   fi
   for item in "${units[@]}"; do
       for rate in 44100 48000 96000; do build/DapresProbe "$item" "$rate" || status=1; done
   done
   node Derived/Rack/tests/live.mjs
   for item in "${units[@]}"; do
       for rate in 44100 48000 96000; do
           RACK_COMPARE_PLAYBACK=1 build/DapresProbe "$item" "$rate" || status=1
       done
       fixture="$PWD/build/restore-${item##*.}.json"
       for rate in 48000 96000; do
           RACK_COMPARE_PLAYBACK=1 RACK_RECALL_EXPORT="$fixture" RACK_RECALL_PATCH="$PWD/test-29-active.json" build/DapresProbe "$item" "$rate" || status=1
       done
       build/Rack_recall "$item/Contents/Resources" "$fixture" || status=1
       RACK_BEADS_TAIL=1 RACK_COMPARE_PLAYBACK=1 RACK_RECALL_PATCH="$PWD/test-beads-tail.json" build/DapresProbe "$item" 48000 || status=1
       RACK_COMPARE_PLAYBACK=1 RACK_LONG_STARTER=1 RACK_HOST_CLOCK=1 build/DapresProbe "$item" 48000 || status=1
   done
else
   cmake --build build --target ShowPanels --parallel 3 || status=1
   for app in build/View_*; do
       if [ "$app" != build/View_StudioRack ] && [ -f "$app" ]; then "$app" || status=1; fi
   done
   cmake --build build --target DapresProbe --parallel 3
   for item in "$PWD"/Packages/Studio-Hardware/*; do build/DapresProbe "$item" 48000 || status=1; done
fi
exit "$status"
