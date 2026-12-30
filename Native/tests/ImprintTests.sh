#!/bin/bash
# After configuration: cmake --build build-mac --config Release --target ImprintTests
# Optional PNG output: set DAPRES_IMPRINT_PNG to an absolute directory.
set -eu
ROOT=$(cd -P -- "$(dirname "$0")/.." && pwd -P)
BUILD=${1:-"$ROOT/build-mac"}
if [[ -x "$BUILD/Release/Facet_ImprintTests" ]]; then BUILD="$BUILD/Release"; fi
printf 'product\tmodel\trate\tblock\ttype\tfirst_sample\tfirst_live_poll_ms\tpeak\tstart_px\tmotion_px\tmoving_pairs\tlive_frames\ttail_peak\tbypass_error\treset_peak\tcompared_floats\tbit_mismatches\tfirst_mismatched_float\tmax_abs_delta\tstatus\n'
fail=0
for product in Facet Alloy Matter Frost Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Resonance Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference Inflection; do
  probe="$BUILD/${product}_ImprintTests"
  if [[ ! -x "$probe" ]]; then
    printf 'Missing %s_ImprintTests. Build target ImprintTests first.\n' "$product" >&2
    exit 2
  fi
  "$probe" || fail=1
done
exit "$fail"
