#!/bin/bash
# D’APRÈS • macOS native AUv2 + VST3 • Bash 3.2
# Only submit or notarize uploads a package. No installer is run here.
set -eu
set -o pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=C LANG=C
umask 077
unset CDPATH
usage() {
  cat <<'EOF'
D’APRÈS  |  Mac AUv2 + VST3
  /bin/bash package.sh check --au FILE.component --vst3 FILE.vst3 --team TEAMID --id PACKAGE.ID --version X.Y.Z --out NEW_DIR
  /bin/bash package.sh build [same options as check]
  /bin/bash package.sh submit --out DIR --profile KEYCHAIN_PROFILE
  /bin/bash package.sh notarize --out DIR --profile KEYCHAIN_PROFILE
  /bin/bash package.sh resume --out DIR --profile KEYCHAIN_PROFILE [--submission UUID]
  /bin/bash package.sh verify --out DIR
  check     Input, architecture, version and identity checks. No upload.
  build     Stage copies, sign both plug-ins, timestamp and check a candidate signed.pkg.
  submit    Submit once, retain the ID, use resume to finish.
  notarize  Submit this package to Apple once. Wait up to 15 minutes, staple, assess.
  resume    Resume an existing submission without re-upload. UUID only for lost receipt.
  verify    Verify the final PKG hash, signature, ticket and Gatekeeper assessment.
EOF
}
fail() { printf '\n[停止] %s\n' "$*" >&2; exit 1; }
note() { printf '%s\n' "$*"; }
plain() { [[ -n "$1" && "$1" != -* && ! "$1" =~ [[:cntrl:]] ]]; }
valid_team() { [[ "$1" =~ ^[0-9A-Z]{10}$ ]]; }
valid_version() { [[ "$1" =~ ^[0-9]+[.][0-9]+[.][0-9]+$ ]]; }
valid_id() { [[ "$1" =~ ^[a-zA-Z0-9][a-zA-Z0-9-]*([.][a-zA-Z0-9][a-zA-Z0-9-]*)+$ ]]; }
valid_uuid() { [[ "$1" =~ ^[A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12}$ ]]; }
valid_leaf() { plain "$1" && [[ "$1" != */* && "$1" != .* && "$1" != *:* && "$1" != *\\* ]]; }
sha() { shasum -a 256 <"$1" | awk '{print $1}'; }
readable() { [[ -s "$1" && -f "$1" && ! -L "$1" ]] || fail "通常ファイルを確認できません $1"; }
require_tool() { command -v "$1" >/dev/null || fail "必要なツールがありません $1"; }
field() { /usr/libexec/PlistBuddy -c "Print :$2" "$1"; }
plist_value() { plutil -extract "$2" raw -o - "$1"; }
fresh() { [[ ! -e "$1" && ! -L "$1" ]] || fail "既存のパスには書き込みません $1"; }
watch_out() { [[ "$1/" != "$AU/"* && "$1/" != "$VST/"* ]] || fail '出力先は入力バンドルの外にしてください。'; }
canon_dir() { (cd -P -- "$1" && pwd -P); }
# Resolve existing ancestors first, even when the destination is several levels deep.
new_path() {
  local p="$1" tail= part
  [[ "$p" = /* ]] || p="$PWD/$p"
  [[ "$p" != */../* && "$p" != */.. && "$p" != */. ]] || fail '出力先に親ディレクトリ指定は使えません。'
  while [[ ! -d "$p" ]]; do
    fresh "$p"
    part="${p##*/}"
    [[ -z "$part" || "$part" == . ]] || tail="/$part$tail"
    p="${p%/*}"; [[ -n "$p" ]] || p=/
  done
  p=$(canon_dir "$p") || return 1
  printf '%s%s\n' "${p%/}" "$tail"
}

CMD=${1:-help}
case "$CMD" in
  --help|-h|help) usage; exit 0 ;;
  check|build|submit|notarize|resume|verify) shift ;;
  *) usage >&2; fail '不明なサブコマンドです。' ;;
esac
AU= VST= TEAM= PKGID= VERSION= OUT= PROFILE= RECOVERY=
seen=' '
while [[ $# -gt 0 ]]; do
  [[ $# -ge 2 ]] || fail "値が不足しています $1"
  plain "$2" || fail "引数を確認してください $1"
  [[ "$seen" != *" $1 "* ]] || fail "オプション重複 $1"
  seen="$seen$1 "
  case "$CMD:$1" in
    *:--out) OUT="${2%/}" ;;
    check:--au|build:--au) AU="${2%/}" ;;
    check:--vst3|build:--vst3) VST="${2%/}" ;;
    check:--team|build:--team) TEAM=$2 ;;
    check:--id|build:--id) PKGID=$2 ;;
    check:--version|build:--version) VERSION=$2 ;;
    submit:--profile|notarize:--profile|resume:--profile) PROFILE=$2 ;;
    resume:--submission) RECOVERY=$2 ;;
    *) fail "$CMD に指定できないオプション $1" ;;
  esac
  shift 2
done
[[ -n "$OUT" ]] || fail '--out を指定してください。'
case "$CMD" in
  check|build)
    valid_version "$VERSION" || fail '--version は 1.0.0 の形式で指定してください。'
    valid_team "$TEAM" || fail '--team は証明書に記載された10文字のTeam IDです。'
    valid_id "$PKGID" || fail '--id は逆ドメイン形式のインストーラ識別子です。'
    [[ "$AU" == *.component && "$VST" == *.vst3 ]] || fail 'AUv2とVST3の両方が必要です。' ;;
  submit|notarize|resume)
    [[ -n "$PROFILE" ]] || fail '--profile にキーチェーンのプロファイル名を指定してください。'
    [[ -z "$RECOVERY" ]] || valid_uuid "$RECOVERY" || fail 'Submission ID の形式を確認してください。' ;;
esac
[[ $(uname -s) == Darwin ]] || fail 'この操作は署名用のMacで実行してください。'
[[ $EUID != 0 ]] || fail 'sudo を使わず、証明書を登録したユーザで実行してください。'
SELF=$(canon_dir "$(dirname "$0")")
TMP=$(mktemp -d /private/tmp/dapres-pkg.XXXXXXXX) || fail '一時領域を作成できません。'
cleanup() {
  # Only the directory created by this invocation.
  case "$TMP" in /private/tmp/dapres-pkg.????????) rm -rf -- "$TMP" ;; esac
}
trap cleanup EXIT
trap 'exit 130' INT HUP TERM
for tool in shasum awk grep pkgutil; do require_tool "$tool"; done

# Unique by SHA-1 keychain identifier, not by number of lines in security's output.
select_identity() {
  local kind=$1 file="$TMP/$1.ids" total
  awk -F'"' -v name="Developer ID $kind: " -v team=" ($TEAM)" '
    index($2,name)==1 && substr($2,length($2)-length(team)+1)==team {
      n=split($1,p,/[[:space:]]+/)
      for (i=1;i<=n;i++) if (length(p[i])==40 && p[i] ~ /^[a-fA-F0-9]+$/) {
        key=toupper(p[i]); if (!found[key]++) print key "\t" $2
      }
    }' "$TMP/identities" >"$file"
  total=$(awk 'END{print NR+0}' "$file")
  [[ "$total" -ge 1 ]] || fail "このチームの有効な Developer ID $kind と秘密鍵の組が見つかりません。"
  [[ "$total" == 1 ]] || fail "異なる Developer ID $kind が複数あります。署名ユーザのキーチェーンを確認してください。"
}
# For these plug-ins the build must emit a stand-alone bundle with one executable.
preflight_bundle() {
  local bundle=$1 kind=$2 plist="$1/Contents/Info.plist" exe bin bid version build architectures unexpected
  [[ -d "$bundle" && ! -L "$bundle" ]] || fail "$kind バンドルがありません。"
  valid_leaf "${bundle##*/}" || fail "$kind のファイル名を確認してください。"
  unexpected=$(find "$bundle" ! -type f ! -type d -print | awk 'NR==1 {print}')
  [[ -z "$unexpected" ]] || fail "バンドルにリンクまたは特殊ファイルがあります $unexpected"
  unexpected=$(find "$bundle" \( -name '*.framework' -o -name '*.app' -o -name '*.xpc' -o -name '*.appex' -o -name '*.dylib' -o -name '*.so' -o -name '*.a' -o -name '*.p12' -o -name '*.p8' -o -name '*.key' -o -name '*.pem' -o -name '.git' -o -name '.env' -o -name '*.certSigningRequest' -o -name '*.dSYM' \) -print | awk 'NR==1 {print}')
  [[ -z "$unexpected" ]] || fail "配布対象外または個別の入れ子署名が必要な項目があります $unexpected"
  readable "$plist"
  plutil -lint "$plist" >/dev/null || fail "$kind の Info.plist が不正です。"
  exe=$(field "$plist" CFBundleExecutable) || fail "$kind の実行ファイル指定がありません。"
  valid_leaf "$exe" || fail "$kind の実行ファイル名が不正です。"
  bin="$bundle/Contents/MacOS/$exe"
  readable "$bin"
  [[ -x "$bin" ]] || fail "$kind の実行権限がありません。"
  bid=$(field "$plist" CFBundleIdentifier) || fail "$kind にBundle IDがありません。"
  valid_id "$bid" || fail "$kind のBundle IDを確認してください。"
  version=$(field "$plist" CFBundleShortVersionString)
  build=$(field "$plist" CFBundleVersion)
  [[ "$version" == "$VERSION" && -n "$build" ]] || fail "$kind の版が一致しません。対象 $VERSION 実際 $version ($build)"
  plain "$build" || fail "$kind のビルド番号を確認してください。"
  architectures=$(lipo -archs "$bin" | tr ' ' '\n' | awk 'NF' | sort -u | paste -sd ' ' -)
  case "$architectures" in arm64|'arm64 x86_64'|x86_64) ;; *) fail "$kind のCPUが対象外です $architectures" ;; esac
  if [[ "$kind" == AU ]]; then
    field "$plist" AudioComponents:0:type >/dev/null || fail 'AU のAudioComponentsがありません。'
    AU_BID=$bid; AU_BUILD=$build; AU_ARCH=$architectures; AU_EXEC=$exe
  else
    VST_BID=$bid; VST_BUILD=$build; VST_ARCH=$architectures; VST_EXEC=$exe
  fi
  note "  $kind  $bid  $version ($build)  $architectures"
}
check_candidate() {
  for tool in security plutil lipo ditto codesign pkgbuild; do require_tool "$tool"; done
  [[ ! -L "$AU" && ! -L "$VST" ]] || fail '入力には実体のバンドルを指定してください。'
  AU=$(canon_dir "$AU") || fail 'AUの入力先を確認してください。'
  VST=$(canon_dir "$VST") || fail 'VST3の入力先を確認してください。'
  fresh "$OUT"; OUT=$(new_path "$OUT"); fresh "$OUT"; watch_out "$OUT"
  preflight_bundle "$AU" AU
  preflight_bundle "$VST" VST3
  local au_label=${AU##*/} vst_label=${VST##*/}
  [[ "${au_label%.component}" == "${vst_label%.vst3}" ]] || fail '異なる製品のAUとVST3を同梱できません。'
  [[ "$AU" != "$VST/"* && "$VST" != "$AU/"* ]] || fail 'バンドルが入れ子です。'
  [[ "$AU_BUILD" == "$VST_BUILD" ]] || fail 'CFBundleVersion が両形式で異なります。'
  [[ "$AU_ARCH" == "$VST_ARCH" ]] || fail 'AUとVST3のCPUが一致しません。'
  AUDIR="Components/${AU##*/}"; VSTDIR="VST3/${VST##*/}"
  FINAL="${AU##*/}"; FINAL="${FINAL%.component}-$VERSION.pkg"
  security find-identity -v >"$TMP/identities" || fail 'ログインキーチェーンを確認できません。'
  select_identity Application; select_identity Installer
  APP_HASH=$(cut -f1 "$TMP/Application.ids")
  APP_NAME=$(cut -f2- "$TMP/Application.ids")
  INSTALL_NAME=$(cut -f2- "$TMP/Installer.ids")
  note "  Developer ID Application / Installer  両方有効  Team $TEAM"
}
# Verify the exact signer, identifier, hardening and secure timestamp per architecture.
sign_bundle() {
  local b=$1 bid=$2 arch info
  # Signature resources must remain readable by other local users after a
  # system-wide install. The parent stage remains a private 0700 directory.
  (umask 022; codesign --force --options runtime --timestamp --sign "$APP_HASH" "$b") || fail "時刻付き署名に失敗 $bid"
  codesign --verify --deep --strict --all-architectures --verbose=2 "$b" || fail "署名を検証できません $bid"
  for arch in $AU_ARCH; do
    info=$(codesign --display --verbose=4 --architecture "$arch" "$b" 2>&1)
    printf '%s\n' "$info" >>"$TMP/codesign.txt"
    grep -Fxq "TeamIdentifier=$TEAM" <<<"$info" &&
      grep -Fxq "Identifier=$bid" <<<"$info" &&
      grep -Fxq "Authority=$APP_NAME" <<<"$info" &&
      grep -Eq '^Timestamp=.+' <<<"$info" &&
      grep -Eq 'flags=.*runtime' <<<"$info" || fail "署名者・ID・時刻・Hardened Runtime を確認できません $bid/$arch"
  done
}
pkg_signature() {
  local file=$1 log=$2
  readable "$file"
  if ! pkgutil --check-signature "$file" >"$log" 2>&1; then cat "$log" >&2; fail 'インストーラ署名の検証に失敗しました。'; fi
  grep -Fq 'Developer ID Installer:' "$log" &&
    grep -F "Developer ID Installer:" "$log" | grep -Fq "($TEAM)" &&
    grep -Eiq '(^|[[:space:]])trusted timestamp([[:space:]:]|$)' "$log" ||
    { cat "$log" >&2; fail 'Developer ID Installer のチームまたは署名時刻が不一致です。'; }
}
xml_string() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }
components_plist() {
  local rel
  printf '%s\n' '<?xml version="1.0" encoding="UTF-8"?>' '<plist version="1.0"><array>'
  for rel in "$AUDIR" "$VSTDIR"; do
    printf '<dict><key>RootRelativeBundlePath</key><string>%s</string>\n' "$(xml_string "$rel")"
    printf '%s\n' '<key>BundleIsRelocatable</key><false/>' '<key>BundleIsVersionChecked</key><true/>' \
      '<key>BundleHasStrictIdentifier</key><true/>' '<key>BundleOverwriteAction</key><string>upgrade</string></dict>'
  done
  printf '%s\n' '</array></plist>'
}
stage_and_validate() {
  local root="$TMP/root" arch validator="$SELF/../validate/validate.sh"
  readable "$validator"
  mkdir -p "$root/Components" "$root/VST3"
  # The only files modified by signing are inside this invocation's private staging tree.
  ditto "$AU" "$root/$AUDIR"
  ditto "$VST" "$root/$VSTDIR"
  chmod -R u=rwX,go=rX "$root"
  if [[ "$AU_ARCH" == 'arm64 x86_64' ]]; then arch=universal; else arch=$AU_ARCH; fi
  /bin/bash "$validator" "$root/$AUDIR" "$root/$VSTDIR" --arch "$arch" 2>&1 | tee "$TMP/preflight.txt" || fail '静的検証で問題が見つかりました。'
}
build_candidate() {
  local root="$TMP/root" pkg="$TMP/signed.pkg" name
  sign_bundle "$root/$AUDIR" "$AU_BID"
  sign_bundle "$root/$VSTDIR" "$VST_BID"
  if [[ ${DAPRES_SIGNED_TEST:-} == 1 ]]; then
    local probe="$SELF/../build-mac/DapresProbe"
    [[ -x "$probe" && ! -L "$probe" ]] || fail '署名後検査用のホストが見つかりません。'
    "$probe" "$root/$AUDIR" || fail '署名した AU の動作に問題があります。'
    "$probe" "$root/$VSTDIR" || fail '署名した VST3 の動作に問題があります。'
    for bundle in "$root/$AUDIR" "$root/$VSTDIR"; do
      if [[ "$VERSION" == 0.7.5 ]]; then
        local execname fmt
        execname=$(field "$bundle/Contents/Info.plist" CFBundleExecutable)
        fmt=VST3
        if [[ "$bundle" == *.component ]]; then fmt=AU; fi
        /usr/bin/perl "$SELF/VoiceAudit.pl" "$bundle/Contents/MacOS/$execname" > "$TMP/voice-$fmt.tsv" ||
          fail "新旧音色の照合に失敗しました $execname"
        awk -F '\t' -v prod="$execname" -v fmt="$fmt" '
          NF!=9 || $1!=prod || $2!=fmt || ($3!="arm64" && $3!="x86_64") {bad=1}
          {seen[$3]++; for (i=4;i<=9;i++) if ($i !~ /^[0-9]+$/) bad=1}
          $4!=0 || $5!=0 || $8!=0 || $9!=0 {bad=1}
          END {exit (bad || NR!=2 || seen["arm64"]!=1 || seen["x86_64"]!=1)}' "$TMP/voice-$fmt.tsv" ||
          fail "旧版の音色または未検査のCPUがあります $execname"
      fi
      codesign --verify --deep --strict --all-architectures "$bundle" || fail '実行検査後の署名に問題があります。'
    done
  fi
  components_plist >"$TMP/components.plist"
  plutil -lint "$TMP/components.plist" >/dev/null
  pkgbuild --root "$root" --component-plist "$TMP/components.plist" --ownership recommended \
    --install-location /Library/Audio/Plug-Ins --identifier "$PKGID" --version "$VERSION" \
    --timestamp --sign "$INSTALL_NAME" "$pkg" || fail 'pkgbuild に失敗しました。'
  pkg_signature "$pkg" "$TMP/pkg-signature.txt"
  grep -Fq "$INSTALL_NAME" "$TMP/pkg-signature.txt" || fail 'Installerの署名名が異なります。'
  pkgutil --payload-files "$pkg" >"$TMP/payload.raw"
  sed -e 's|^\./||' -e 's|^/||' -e 's|^Library/Audio/Plug-Ins/||' "$TMP/payload.raw" >"$TMP/payload.txt"
  grep -Fxq "$AUDIR/Contents/MacOS/$AU_EXEC" "$TMP/payload.txt" &&
    grep -Fxq "$VSTDIR/Contents/MacOS/$VST_EXEC" "$TMP/payload.txt" || fail 'pkg内の実行ファイルを確認できません。'
  mkdir -p "$(dirname "$OUT")"
  mkdir "$OUT" || fail '出力先を確保できません。既存ファイルは上書きしません。'
  for name in signed.pkg components.plist codesign.txt pkg-signature.txt payload.txt preflight.txt; do
    cp "$TMP/$name" "$OUT/$name"
  done
  printf '%s\n' "$TEAM" >"$OUT/team.txt"
  printf '%s\n' "$FINAL" >"$OUT/filename.txt"
  sha "$OUT/signed.pkg" >"$OUT/signed.sha256"
  {
    printf 'PackageID=%s\nVersion=%s\nBuild=%s\nArchitectures=%s\nTeam=%s\n' "$PKGID" "$VERSION" "$AU_BUILD" "$AU_ARCH" "$TEAM"
    printf 'AU=%s\nAUPath=/Library/Audio/Plug-Ins/%s\nVST3=%s\nVST3Path=/Library/Audio/Plug-Ins/%s\n' "$AU_BID" "$AUDIR" "$VST_BID" "$VSTDIR"
    printf 'SHA256=%s\n' "$(cat "$OUT/signed.sha256")"
  } >"$OUT/manifest.txt"
  note "[署名済み・未公証] $OUT/signed.pkg"
}

open_candidate() {
  [[ -d "$OUT" && ! -L "$OUT" ]] || fail 'build で作ったフォルダを指定してください。'
  OUT=$(canon_dir "$OUT")
  for item in team.txt filename.txt signed.sha256 signed.pkg manifest.txt; do readable "$OUT/$item"; done
  TEAM=$(cat "$OUT/team.txt"); valid_team "$TEAM" || fail 'Team IDを確認できません。'
  FINAL=$(cat "$OUT/filename.txt")
  valid_leaf "$FINAL" && [[ "$FINAL" == *.pkg && "$FINAL" != signed.pkg ]] || fail '出力名が不正です。'
  CANDIDATE="$OUT/signed.pkg"
  ORIGINAL=$(cat "$OUT/signed.sha256")
  [[ "$ORIGINAL" =~ ^[0-9a-f]{64}$ && $(sha "$CANDIDATE") == "$ORIGINAL" ]] || fail '署名後のpkgが変わっています。'
  grep -Fxq "SHA256=$ORIGINAL" "$OUT/manifest.txt" && grep -Fxq "Team=$TEAM" "$OUT/manifest.txt" || fail 'manifestと一致しません。'
  pkg_signature "$CANDIDATE" "$TMP/pkg-before.txt"
  SUB="$OUT/submission"
  require_tool xcrun; require_tool spctl
  xcrun --find stapler >/dev/null || fail 'Xcode の stapler が必要です。'
}
assess() {
  local artifact=$1 logdir=$2
  pkg_signature "$artifact" "$logdir/final-signature.txt"
  if ! xcrun stapler validate "$artifact" >"$logdir/ticket.txt" 2>&1; then
    cat "$logdir/ticket.txt" >&2; fail '公証チケットの確認に失敗しました。'
  fi
  if ! spctl --assess --type install --verbose=4 "$artifact" >"$logdir/gatekeeper.txt" 2>&1; then
    cat "$logdir/gatekeeper.txt" >&2; fail 'Gatekeeper によるインストール評価に失敗しました。'
  fi
  grep -Fq 'Notarized Developer ID' "$logdir/gatekeeper.txt" || {
    cat "$logdir/gatekeeper.txt" >&2; fail 'Gatekeeper の公証済み判定を読み取れません。'
  }
}
submit_once() {
  fresh "$SUB"
  # Verify the profile before reserving the single upload slot. Do not retain account history.
  if [[ $FINAL == *-0.7.5.pkg ]]; then
    local seen
    seen=$(xcrun notarytool history --keychain-profile "$PROFILE" --output-format plist |
      plutil -convert xml1 -o - - |
      awk -v file="$FINAL" 'index($0,"<string>"file"</string>"){hit=1}
       /<key>history<\/key>/{ok=1}
       END{if (!ok)exit 1; print hit+0}') || fail 'Appleの提出履歴を確認できません。送信していません。'
    [[ "$seen" == 0 ]] || fail "同名のApple提出履歴が見つかりました。元の作業フォルダの記録から再開してください。 $FINAL"
  else
    xcrun notarytool history --keychain-profile "$PROFILE" --output-format plist >/dev/null ||
      fail 'Appleとの通信とキーチェーンのプロファイルを確認してください。パッケージは未送信です。'
  fi
  mkdir "$SUB" || fail '既存の送信があります。resume を使用してください。'
  printf '%s\n' "$ORIGINAL" >"$SUB/input.sha256"
  # Preserve the bytes but identify this product in notarytool history.
  ln "$CANDIDATE" "$SUB/$FINAL" || fail '提出名を設定できません。ローカルのAPFSを使用してください。'
  note "Apple に提出します  $FINAL  SHA-256 $ORIGINAL"
  if ! xcrun notarytool submit "$SUB/$FINAL" --no-wait --no-progress --keychain-profile "$PROFILE" \
       --output-format plist >"$SUB/submit.plist"; then
    fail '送信結果が未確定です。再送せず notarytool history でIDを確認し resume を使ってください。'
  fi
  JOB=$(plist_value "$SUB/submit.plist" id) || fail '提出IDが読み取れません。history で提出状況を確認してください。'
  valid_uuid "$JOB" || fail '提出IDが不正です。'
  printf '%s\n' "$JOB" >"$SUB/id.txt"
}
resume_job() {
  [[ -d "$SUB" && ! -L "$SUB" ]] || fail 'このフォルダには提出記録がありません。'
  readable "$SUB/input.sha256"
  [[ $(cat "$SUB/input.sha256") == "$ORIGINAL" ]] || fail '提出済みのpkgと異なります。'
  if [[ -e "$SUB/id.txt" ]]; then
    readable "$SUB/id.txt"; JOB=$(cat "$SUB/id.txt")
    [[ -z "$RECOVERY" || "$JOB" == "$RECOVERY" ]] || fail '提出IDが一致しません。'
  elif [[ -n "$RECOVERY" ]]; then
    JOB=$RECOVERY
  else
    readable "$SUB/submit.plist"
    JOB=$(plist_value "$SUB/submit.plist" id) || fail 'history で提出IDを確認し resume に --submission UUID を指定してください。'
  fi
  valid_uuid "$JOB" || fail '提出IDを確認できません。'
}
finish_job() {
  local run status current logsum
  note "Submission ID  $JOB"
  run=$(mktemp -d "$SUB/check.XXXXXXXX") || fail '検証フォルダを作成できません。'
  # Limit cumulative waiting for consecutive outstanding jobs in a release batch.
  local wait_time=15m
  if [[ ${DAPRES_BATCH_WAIT:-} == 1 ]]; then wait_time=1m; fi
  # Separate submit/wait/info makes a timeout resumable without duplicate uploads.
  xcrun notarytool wait "$JOB" --keychain-profile "$PROFILE" --timeout "$wait_time" --output-format plist >"$run/wait.plist" ||
    note '待ち時間が終了したため処理状況を再取得します。'
  xcrun notarytool info "$JOB" --keychain-profile "$PROFILE" --output-format plist >"$run/info.plist" ||
    fail '状態を取得できません。しばらく待って resume で再確認してください。'
  status=$(plist_value "$run/info.plist" status)
  current=$(plist_value "$run/info.plist" id)
  [[ $(printf '%s' "$current" | tr A-F a-f) == $(printf '%s' "$JOB" | tr A-F a-f) ]] || fail 'Appleの応答に別の提出IDが含まれています。'
  note "Apple  $status"
  case "$status" in
    Accepted) ;;
    Invalid|Rejected)
      if xcrun notarytool log "$JOB" --keychain-profile "$PROFILE" "$run/notary.json"; then
        note "Apple の問題詳細  $run/notary.json"
      fi
      fail '公証は承認されませんでした。内容を修正し、新しい出力先でビルドしてください。' ;;
    'In Progress') note 'Apple 審査中。受領番号を保持しました。'; exit 75 ;;
    *) fail '未承認です。時間を置いて resume を使ってください。再送は不要です。' ;;
  esac
  xcrun notarytool log "$JOB" --keychain-profile "$PROFILE" "$run/notary.json" ||
    fail '公証ログ未取得です。resume を使ってください。'
  logsum=$(plist_value "$run/notary.json" sha256 | tr A-F a-f) || fail 'Appleの公証ログにSHA-256がありません。'
  [[ "$logsum" == "$ORIGINAL" && $(sha "$CANDIDATE") == "$ORIGINAL" ]] || fail 'Appleの受領ファイルと署名済みpkgが異なります。'
  # Stapling changes the bytes. Never staple the original submission in place.
  cp "$CANDIDATE" "$run/result.pkg"
  xcrun stapler staple "$run/result.pkg" || fail '公証チケットの添付に失敗しました。少し待ち resume を使ってください。'
  assess "$run/result.pkg" "$run"
  printf '%s  %s\n' "$(sha "$run/result.pkg")" "$FINAL" >"$run/final.sha256"
  chmod 644 "$run/result.pkg" "$run/final.sha256"
  fresh "$OUT/$FINAL"; fresh "$OUT/$FINAL.sha256"
  # Reserve paths atomically on the same local volume. Never replace an earlier release.
  ln "$run/result.pkg" "$OUT/$FINAL" && ln "$run/final.sha256" "$OUT/$FINAL.sha256" ||
    fail '出力先が使用中かハードリンク非対応です。ローカルAPFS上で実行してください。'
  note "[公証と検証完了] $OUT/$FINAL"
  note "監査記録  $run"
}
verify_final() {
  local expected
  readable "$OUT/$FINAL"
  readable "$OUT/$FINAL.sha256"
  expected=$(cat "$OUT/$FINAL.sha256")
  [[ "$expected" == "$(sha "$OUT/$FINAL")  $FINAL" ]] || fail '最終pkgのSHA-256が一致しません。'
  assess "$OUT/$FINAL" "$TMP"
  note "[検証完了] $FINAL  署名・チケット・Gatekeeper・SHA-256"
}
case "$CMD" in
  check|build)
    check_candidate
    stage_and_validate
    if [[ "$CMD" == build ]]; then build_candidate; else note '[事前確認完了] 未署名・未送信'; fi ;;
  submit|notarize|resume)
    open_candidate
    fresh "$OUT/$FINAL"; fresh "$OUT/$FINAL.sha256"
    xcrun --find notarytool >/dev/null || fail 'Xcode の notarytool が必要です。'
    if [[ "$CMD" == submit ]]; then
      submit_once
      note "Submission ID  $JOB"
      exit 0
    fi
    if [[ "$CMD" == notarize ]]; then submit_once; else resume_job; fi
    finish_job ;;
  verify) open_candidate; verify_final ;;
esac
