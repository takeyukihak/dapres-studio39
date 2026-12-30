#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
if [ "$1" = rack ]; then
   cmake --build build --target View_StudioRack --parallel 3
   ln -sfn "$PWD/Derived/Resources" build/Resources
   build/View_StudioRack
   cmake --build build --target DapresProbe --parallel 3
   for item in "$PWD"/Packages/Studio-Rack/*; do
       for rate in 44100 48000 96000; do build/DapresProbe "$item" "$rate"; done
   done
else
   cmake --build build --target ShowPanels --parallel 3
   ln -sfn "$PWD/Derived/Resources" build/Resources
   for app in build/View_*; do
       if [ "$app" != build/View_StudioRack ] && [ -f "$app" ]; then "$app"; fi
   done
   cmake --build build --target DapresProbe --parallel 3
   for item in "$PWD"/Packages/Studio-Hardware/*; do build/DapresProbe "$item" 48000; done
fi
