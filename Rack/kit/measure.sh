#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
sw_vers
uname -m
cmake --build build --target Rack_profile --parallel 3
node Derived/Rack/tests/live.mjs
python3 - <<'PY'
import json
from pathlib import Path
patch = json.loads(Path("test-29-active.json").read_text())
nodes = patch["nodes"]
if [n["key"] for n in nodes] != ["n" + str(i) for i in range(1, 30)]:
    raise ValueError("Unexpected fixture")
nodes[3], nodes[-1] = nodes[-1], nodes[3]
nodes[3]["key"], nodes[-1]["key"] = "n4", "n29"
Path("alternate-test-29-active.json").write_text(json.dumps(patch, separators=(",", ":")))
PY
status=0
for rate in 48000 96000; do
    patches=(test-29-active.json alternate-test-29-active.json)
    if [[ "$rate" == 96000 ]]; then patches=(alternate-test-29-active.json test-29-active.json); fi
    for patch in "${patches[@]}"; do
        echo "Worker test $patch $rate"
        build/Rack_profile Derived/Resources 1024 "$patch" "$rate" || status=1
    done
done
exit "$status"
