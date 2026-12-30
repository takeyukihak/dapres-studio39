#!/bin/bash
# Run independently of JUCE and CMake. All generated files are temporary.
set -eu
cd "$(dirname "$0")/.."
out="$(mktemp -d "${TMPDIR:-/tmp}/dapres-matter.XXXXXXXX")"
trap 'rm -rf "$out"' EXIT
flags=(-std=c++17 -O2 -DTEST=1 -I. -Imi -I../../third_party/mi -include ../Compat.h
       -fno-strict-aliasing -fwrapv -ffp-contract=off)
if [ "${SANITIZE:-0}" = 1 ];then
    flags+=(-O1 -g -fsanitize=address,undefined -fno-omit-frame-pointer)
    if [ "$(uname)" = Linux ];then flags+=(-no-pie);fi
fi
files=(Matter.cpp tests/MatterTest.cpp ../../third_party/mi/stmlib/utils/random.cc
       ../../third_party/mi/stmlib/dsp/{atan,units}.cc)
while IFS= read -r file;do files+=("$file");done < <(find mi -type f -name '*.cc' | LC_ALL=C sort)
"${CXX:-c++}" "${flags[@]}" "${files[@]}" -o "$out/check"
"$out/check"
