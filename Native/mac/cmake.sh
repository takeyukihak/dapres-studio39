#!/bin/bash
# Sourced only when no configured installation of CMake 3.22+ was found.
# Kitware 4.5.2 release, macos-universal.tar.gz, published 2026-12-18.
# https://github.com/Kitware/CMake/releases/tag/v4.5.2
[[ "${BASH_SOURCE[0]}" != "$0" ]] || exit 2
CM_FILE=cmake-4.5.2-macos-universal
CM_URL="https://github.com/Kitware/CMake/releases/download/v4.5.2/$CM_FILE.tar.gz"
CM_SHA='55d0cc30ab949dfa074a84cce5b90b45554ed035e032cd6470bc8dae09e86778'

check_archive() {
  local hash
  regular "$1" || return 1
  hash=$(shasum -a 256 <"$1" | awk '{print $1}') || return 1
  [[ "$hash" == "$CM_SHA" ]]
}
check_cmake_app() {
  local app="$1/$CM_FILE/CMake.app" binary metadata file version
  binary="$app/Contents/bin/cmake"
  [[ -d "$app" && ! -L "$app" && ! -L "$1/$CM_FILE" && ! -L "$app/Contents" && ! -L "$app/Contents/bin" ]] || return 1
  regular "$binary" && [[ -x "$binary" ]] || return 1
  codesign --verify --strict --deep --all-architectures "$app" || return 1
  codesign --verify --strict --all-architectures "$binary" || return 1
  for file in "$app" "$binary"; do
    metadata=$(codesign --display --verbose=4 "$file" 2>&1) || return 1
    grep -Fxq 'TeamIdentifier=W38PE5Y733' <<<"$metadata" || return 1
    grep -Fq 'Authority=Developer ID Application: Kitware Inc.' <<<"$metadata" || return 1
  done
  spctl --assess --type execute --verbose=4 "$app" || return 1
  version=$("$binary" --version | awk 'NR==1 {print $3}') || return 1
  [[ "$version" == 4.5.2 ]] || return 1
  CMAKE=$binary
  say 'CMake 4.5.2  /  Kitware のアーカイブ・署名・Gatekeeper を確認しました。'
}
local_cmake() {
  local cache archive reply
  # Revalidate both the pinned archive and the application on every use.
  for cache in "$ROOT"/.dapres-cmake-4.5.2-????????; do
    [[ -d "$cache" && ! -L "$cache" && -O "$cache" ]] || continue
    regular "$cache/.ready" || continue
    if check_archive "$cache/$CM_FILE.tar.gz" && check_cmake_app "$cache"; then return 0; fi
    say '保存済みCMakeの検証に失敗しました。手動の入手方法を使ってください。'
    return 1
  done
  # Only Release.command requests automatic acquisition. Plain builds stay offline.
  [[ "$MODE" == prepare && ( ${DAPRES_PREPARE_CMAKE:-} == auto || ( -t 0 && -t 3 ) ) ]] || return 1
  # Reuse only an exact Kitware tarball from a known adjacent kit. The
  # old application, working directory and all release state stay untouched.
  local sibling candidate src
  archive=''
  for sibling in "$ROOT/../Dapres_Mac_071" "$ROOT/../Dapres_37_Mac_071_Fix" "$ROOT/../Dapres_39_Mac_073" "$ROOT/../Dapres_39_Integrated_Mac" "$HOME/Downloads/Dapres_39_Integrated_Mac" "$HOME/Downloads/Dapres_39_Auto_Mac"; do
    [[ -d "$sibling" && ! -L "$sibling" && -O "$sibling" ]] || continue
    for candidate in "$sibling"/.dapres-cmake-4.5.2-????????; do
      [[ -d "$candidate" && ! -L "$candidate" && -O "$candidate" ]] || continue
      src="$candidate/$CM_FILE.tar.gz"
      regular "$candidate/.ready" && check_archive "$src" || continue
      cache=$(mktemp -d "$ROOT/.dapres-cmake-4.5.2-XXXXXXXX") || return 1
      archive="$cache/$CM_FILE.tar.gz"
      cp "$src" "$archive" || return 1
      say '以前のキットからCMakeの公式アーカイブをコピーしました。再検証します。'
      break 2
    done
  done
  if [[ -z "$archive" ]]; then
    say 'CMake 3.22以降が見つかりません。Kitware公式の4.5.2（約89 MB）を取得します。'
    say 'このキット内だけに保存し、SHA-256・署名・Gatekeeperを検証してから使います。'
    if [[ ${DAPRES_PREPARE_CMAKE:-} != auto ]]; then
      printf '取得して続けますか？ [y/N] ' >&3
      IFS= read -r reply || return 1
      case "$reply" in y|Y|yes|Yes|YES) ;; *) return 1 ;; esac
    fi
    cache=$(mktemp -d "$ROOT/.dapres-cmake-4.5.2-XXXXXXXX") || return 1
    archive="$cache/$CM_FILE.tar.gz"
    say 'Kitware公式からCMakeを取得しています。'
    # Ignore curl preferences and reject non-HTTPS redirects. No shell commands
    # are fetched or evaluated. The untrusted archive is never unpacked on a mismatch.
    curl -q --fail --silent --show-error --proto '=https' --proto-redir '=https' \
      --tlsv1.2 --location --max-redirs 5 --connect-timeout 20 --max-time 600 \
      --max-filesize 125829120 --output "$archive" "$CM_URL" || return 1
  fi
  if ! check_archive "$archive"; then
    say 'SHA-256 が一致しません。アーカイブを展開せず停止します。'
    return 1
  fi
  tar -xzf "$archive" -C "$cache" || return 1
  if ! check_cmake_app "$cache"; then
    say 'Kitwareの署名、Gatekeeper、または版番号を確認できません。'
    return 1
  fi
  (set -C; printf '%s\n' "$CM_SHA" >"$cache/.ready") || return 1
  return 0
}
