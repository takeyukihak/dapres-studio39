#!/bin/bash
# D’APRÈS • AUv2 and VST3 • macOS / Bash 3.2+
set -eu
set -o pipefail
unset CDPATH
export LC_ALL=C LANG=C
# Only fixed stage names and the known product names may enter the shareable report.
progress() {
  if [[ ${DAPRES_REPORT:-} == 1 && -f "$ROOT/report.txt" && ! -L "$ROOT/report.txt" ]]; then
    printf '  %s\n' "$*" >>"$ROOT/report.txt"
  fi
}
help_mac() {
  cat <<'HELP'
/bin/bash BuildMac.sh
/bin/bash BuildMac.sh package --team TEAMID [--out NEW_DIR]

Default: build Universal Release (arm64 + x86_64) and validate 29 pairs plus DSP.
package: sign the 29 previously built pairs and create 29 local signed.pkg files.
The package command uses Apple's secure timestamp service. Neither command submits files.
Set DAPRES_JOBS=1 to reduce memory use. The default is 2 compile jobs.
HELP
}
fail() { printf '\n[停止] %s\n' "$*" >&2; exit 1; }
CM_LINK='https://cmake.org/download/'
CM_DMG='https://github.com/Kitware/CMake/releases/download/v4.5.2/cmake-4.5.2-macos-universal.dmg'
XC_LINK='https://developer.apple.com/xcode/resources/'
MODE=build
TEAM=
ROOT=$(cd -P -- "$(dirname "$0")" && pwd -P)
BUILD="$ROOT/build-mac"
OUT="$ROOT/dist-mac"
if (( $# )); then
  case "$1" in
    help|--help|-h) help_mac; exit 0 ;;
    package) MODE=package; shift ;;
    *) help_mac >&2; exit 2 ;;
  esac
  [[ $# == 2 || $# == 4 ]] || { help_mac >&2; exit 2; }
  [[ "$1" == --team && "$2" =~ ^[A-Z0-9]{10}$ ]] || fail '--team には10文字のTeam IDを指定してください。'
  TEAM=$2; shift 2
  if (( $# )); then
    [[ "$1" == --out && -n "$2" && "$2" != -* && "$2" != */ ]] || fail '--out には新規フォルダのパスを指定してください。'
    OUT=$2
    [[ "$OUT" == /* ]] || OUT="$PWD/$OUT"
  fi
fi
[[ $(/usr/bin/uname -s) == Darwin ]] || fail '署名・ビルド用のMacで実行してください。'
[[ $EUID != 0 ]] || fail 'sudo を付けずに実行してください。'
# Resolve CMake from supported installation paths first. Use a standard system
# PATH for compiler and signing utilities. No system installation.
USER_CMAKE=$(command -v cmake || true)
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
[[ ! -L "$BUILD" && -f "$ROOT/CMakeLists.txt" && -f "$ROOT/validate/validate.sh" && -f "$ROOT/mac/package.sh" ]] ||
  fail 'キット全体を展開し、build-mac がリンクになっていないことをご確認ください。'
PRODUCTS=(Resonance Frost Inflection Facet Alloy Matter Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference)
JOBS=${DAPRES_JOBS:-2}
[[ "$JOBS" =~ ^([1-9]|1[0-6])$ ]] || fail 'DAPRES_JOBS は1〜16で指定してください。'
find_cmake() {
  local candidate ver
  for candidate in /Applications/CMake.app/Contents/bin/cmake "$HOME/Applications/CMake.app/Contents/bin/cmake" \
    /opt/homebrew/bin/cmake /usr/local/bin/cmake /opt/local/bin/cmake "$USER_CMAKE"; do
    [[ "$candidate" == /* && -f "$candidate" && -x "$candidate" ]] || continue
    ver=$("$candidate" --version | awk 'NR==1 {print $3}') || continue
    if awk -v v="$ver" 'BEGIN{split(v,x,"."); exit !(x[1]+0>3 || (x[1]==3 && x[2]+0>=22))}'; then
      CMAKE=$candidate
      printf 'CMake  %s   %s\n' "$ver" "$candidate"
      return 0
    fi
  done
  if [[ ${DAPRES_PREPARE_CMAKE:-} == auto || ( ${DAPRES_PREPARE_CMAKE:-} == 1 && -t 0 && -t 1 ) ]]; then
    exec 3>&1
    regular() { [[ -f "$1" && -s "$1" && ! -L "$1" ]]; }
    say() { printf '%s\n' "$*" >&3; }
    MODE=prepare
    source "$ROOT/mac/cmake.sh"
    if local_cmake; then MODE=build; exec 3>&-; return 0; fi
    MODE=build
    exec 3>&-
  fi
  printf 'CMake 3.22以降が必要です。macOS Universal の .dmg から CMake.app を「アプリケーション」に置いてください。\n%s\n%s\n' "$CM_LINK" "$CM_DMG" >&2
  return 1
}
missing=0
if [[ "$MODE" == build ]]; then
  progress CMake
  find_cmake || missing=1
fi
if ! xcode-select -p >/dev/null 2>&1 || ! xcrun --sdk macosx --show-sdk-path >/dev/null 2>&1; then
  printf 'Xcode または Command Line Tools が必要です。ターミナルで xcode-select --install を実行できます。\n%s\n' "$XC_LINK" >&2
  missing=1
else
  for tool in clang++ lipo otool nm make; do
    if ! xcrun --find "$tool" >/dev/null 2>&1; then
      printf '%s が見つかりません。Xcode の初期設定を確認してください。\n%s\n' "$tool" "$XC_LINK" >&2
      missing=1
    fi
  done
fi
[[ $missing == 0 ]] || fail '不足しているツールを設定後に再実行してください。'
paths_for() {
  local base="$BUILD/$1_artefacts/Release"
  AU="$base/AU/$1.component"
  VST="$base/VST3/$1.vst3"
}
VERSION=$(awk '$1=="project(DapresNative" && $2=="VERSION" {print $3;exit}' "$ROOT/CMakeLists.txt")
[[ "$VERSION" =~ ^[0-9]+[.][0-9]+[.][0-9]+$ ]] || fail 'CMakeLists.txt に設定された製品版番号を確認してください。'
printf 'D’APRÈS   %s   Universal  /  arm64 + x86_64\n' "$VERSION"

if [[ "$MODE" == build ]]; then
  for source in native/Engine.cpp native/Editor.cpp native/Processor.cpp third_party/JUCE-8.0.12.tar.gz \
    third_party/mi/rings/dsp/part.cc third_party/mi/clouds/dsp/granular_processor.cc third_party/mi/stmlib/dsp/units.cc; do
    [[ -s "$ROOT/$source" ]] || fail "キット内で見つかりません $source"
  done
  if [[ -e "$BUILD" ]]; then
    [[ -d "$BUILD" && ! -L "$BUILD/.dapres-build" && -f "$BUILD/.dapres-build" && $(cat "$BUILD/.dapres-build") == "$ROOT" ]] ||
      fail '別の build-mac が存在します。元のフォルダを残し、キットを別の場所に展開してください。'
    if [[ -s "$BUILD/CMakeCache.txt" ]]; then
      grep -Fxq "CMAKE_HOME_DIRECTORY:INTERNAL=$ROOT" "$BUILD/CMakeCache.txt" || fail '別のソースツリーのCMakeキャッシュです。'
    fi
  else
    mkdir "$BUILD" || fail '書き込み可能な場所にキットを展開してください。'
    printf '%s\n' "$ROOT" >"$BUILD/.dapres-build"
  fi
  progress "Configure Universal"
  printf '\n1/5   CMake 設定   /   Release\n'
  export CMAKE_BUILD_PARALLEL_LEVEL="$JOBS"
  "$CMAKE" -S "$ROOT" -B "$BUILD" -G 'Unix Makefiles' \
    -DCMAKE_BUILD_TYPE=Release '-DCMAKE_OSX_ARCHITECTURES=arm64;x86_64' \
    -DCMAKE_OSX_DEPLOYMENT_TARGET=12.0 -DDAPRES_UI_TESTS=ON -DDAPRES_CLASSIC=OFF || fail 'CMake の設定に失敗しました。直前の最初のエラーをご確認ください。'
  progress "Compile and link DapresAll"
  printf '\n2/5   29機種 × AUv2・VST3   /   並列数 %s\n' "$JOBS"
  "$CMAKE" --build "$BUILD" --config Release --parallel "$JOBS" --target \
    DapresAll ||
    fail 'コンパイルまたはリンクに失敗しました。署名と公証は行っていません。'
  progress "Mach-O and Info.plist"
  printf '\n3/5   58バンドルの静的検査\n'
  for product in "${PRODUCTS[@]}"; do
    paths_for "$product"
    progress "Architecture and metadata $product"
    /bin/bash "$ROOT/validate/validate.sh" "$AU" "$VST" --arch universal || fail "$product の検査に失敗しました。"
  done
  printf '\n4/5   このMacのCPUで音声処理を検査します。音は出ません。\n'
  progress "ClassicTests"
  "$BUILD/ClassicTests" >"$BUILD/ClassicTests.txt" 2>&1 ||
    { tail -n 8 "$BUILD/ClassicTests.txt" >&2; fail '旧パネル用の音声エンジン検査で問題を検出しました。'; }
  tail -n 1 "$BUILD/ClassicTests.txt"
  progress "EngineTests"
  "$BUILD/EngineTests" >"$BUILD/EngineTests.txt" 2>&1 ||
    { tail -n 8 "$BUILD/EngineTests.txt" >&2; fail '音声処理で問題を検出しました。build-mac/EngineTests.txt を確認してください。'; }
  tail -n 1 "$BUILD/EngineTests.txt"
  progress "StudioTests"
  "$BUILD/StudioTests" >"$BUILD/StudioTests.txt" 2>&1 || {
    tail -n 8 "$BUILD/StudioTests.txt" >&2
    awk -F '\t' 'NR==FNR { if (FNR>1) { product[$1+0]=$2; mode[$1+0,$3+0]=$4 }; next }
      /^SILENT / { split($0,a," "); id=a[2]+0; k=a[3]+0
       printf "[無音] %s  %s\n", product[id], (k<0 ? "初期状態" : k "  " mode[id,k]) }' "$ROOT/Programs.tsv" "$BUILD/StudioTests.txt" >&2
    fail '音声検査に失敗しました。build-mac/StudioTests.txt を確認してください。'
  }
  tail -n 1 "$BUILD/StudioTests.txt"
  progress "StudioWrapperTests"
  "$BUILD/StudioWrapperTests" >"$BUILD/StudioWrapperTests.txt" 2>&1 || { tail -n 8 "$BUILD/StudioWrapperTests.txt" >&2; fail "JUCEでの検査が完了しませんでした。"; }
  tail -n 1 "$BUILD/StudioWrapperTests.txt"
  progress "InputTests"
  "$BUILD/InputTests" >"$BUILD/InputTests.txt" 2>&1 || fail "InputTests.txt を確認してください。"
  tail -n 1 "$BUILD/InputTests.txt"
  for product in Frost Resonance Inflection; do
    progress "EditorTests $product"
    "$BUILD/${product}_EditorTests" >"$BUILD/${product}_EditorTests.txt" 2>&1 || {
      tail -n 8 "$BUILD/${product}_EditorTests.txt" >&2
      fail "$product の画面テストに失敗しました。"
    }
    tail -n 1 "$BUILD/${product}_EditorTests.txt"
  done
  printf '\n5/5   各プラグインを個別に開き、音声と設定の復元を検査します。\n'
  : > "$BUILD/Probe.txt"
  for product in "${PRODUCTS[@]}"; do
    paths_for "$product"
    for bundle in "$AU" "$VST"; do
      for hz in 44100 48000 96000; do
        progress "Probe ${bundle##*/} $hz"
        printf 'Test  %s  %s Hz\n' "${bundle##*/}" "$hz"
        "$BUILD/DapresProbe" "$bundle" "$hz" 2>&1 | tee -a "$BUILD/Probe.txt" ||
          fail "${bundle##*/} の動作検査に失敗しました。$hz Hz  build-mac/Probe.txt を確認してください。"
      done
    done
  done
  printf '\n[完了] 29機種のビルド・構成・音声・設定復元の検査   %s\n' "$BUILD"
  printf 'Developer ID 署名、Apple への公証提出、DAW での検証は未実施です。\n'
  exit 0
fi

# Explicit packaging is the only path that requests signing. Each product retains
# a fixed Installer receipt identifier. Preflight all 29 pairs before signing.
[[ ! -e "$OUT" && ! -L "$OUT" ]] || fail '出力フォルダが既にあります。--out で別の新規フォルダを指定してください。'
[[ -d "$BUILD" && -f "$BUILD/.dapres-build" && $(cat "$BUILD/.dapres-build") == "$ROOT" ]] ||
  fail '先に引数なしで BuildMac.sh を実行してください。'
grep -Fxq 'DAPRES_CLASSIC:BOOL=OFF' "$BUILD/CMakeCache.txt" || fail '配布用の標準設定でビルドしてください。' 
for action in check build; do
  for product in "${PRODUCTS[@]}"; do
    progress "Package $action $product"
    printf '\n%s  %s\n' "$action" "$product"
    slug=$(printf '%s' "$product" | tr A-Z a-z)
    paths_for "$product"
    if [[ "$action" == check ]]; then
      /bin/bash "$ROOT/validate/validate.sh" "$AU" "$VST" --arch universal >/dev/null ||
        fail "ビルドを確認してください $product"
    fi
    /bin/bash "$ROOT/mac/package.sh" "$action" --au "$AU" --vst3 "$VST" --team "$TEAM" \
      --id "com.dapres-audio.pkg.$slug" --version "$VERSION" --out "$OUT/$product-$VERSION" ||
      fail "$product の $action が完了しませんでした。出力済みの候補があれば、そのまま残ります。"
  done
done
printf '\n[完了] 29件の署名済み候補   %s\nApple への公証提出は未実施です。\n' "$OUT"

