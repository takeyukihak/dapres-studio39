#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
status=0
ln -sfn "$PWD/Derived/Resources" build/Resources
if [ "$1" = rack ]; then
   cmake --build build --target View_StudioRack --parallel 3 && build/View_StudioRack || status=1
   cmake --build build --target DapresProbe --parallel 3
   for item in "$PWD"/Packages/Studio-Rack/*; do
       for rate in 44100 48000 96000; do build/DapresProbe "$item" "$rate" || status=1; done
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
