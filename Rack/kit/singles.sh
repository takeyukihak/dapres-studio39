#!/bin/bash
# SPDX-License-Identifier: AGPL-3.0-only
set -euo pipefail
cmake --build build --target DapresAll --parallel 3
python3 Rack/kit/package.py singles
