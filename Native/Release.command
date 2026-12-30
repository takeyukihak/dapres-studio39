#!/bin/bash
# D’APRÈS Native 0.7.5 • run locally on the signing Mac. Apple is the only submission destination.
set -euo pipefail
unset CDPATH PERL5OPT PERL5LIB PERLLIB
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
cd -P -- "$(dirname "$0")"
[[ $(uname -s) == Darwin && $EUID != 0 ]] || { echo '証明書を登録したMacで、sudoなしで実行してください。'; exit 1; }
ver=$(awk '$1=="project(DapresNative" {print $3;exit}' CMakeLists.txt)
[[ "$ver" == 0.7.5 ]] || exit 1
products=(Resonance Frost Inflection Facet Alloy Matter Scatter Contact Duet Relief Fork Pixel Fold Quartet Press Accord Crest Current Map Divide Liquid Strata Polarity Balance Aperture Logic Junction Impact Reference)
dest="$PWD/release-$ver"
zipfile="$PWD/Dapres-Mac-${ver}-Integrated.zip"
profile=${DAPRES_PROFILE:-Dapres}
team=${DAPRES_TEAM:-}
report="$PWD/report.txt"
lock="$PWD/.dapres-running"
[[ ! -L "$report" && ! -L "$dest" && ! -L "$zipfile" && ! -L "$lock" ]] || exit 1
if ! mkdir "$lock" 2>/dev/null; then
 echo '既に処理中の可能性があります。二重に実行しません。強制終了した場合はREADME.mdをご覧ください。'
 exit 1
fi
phase=preflight
finish() {
 local status=$?
 trap - EXIT
 if [[ $status != 0 ]]; then
   printf 'INCOMPLETE  %s  exit=%s\n' "$phase" "$status" >>"$report"
   printf '\n未完了  %s  /  記録は report.txt にあります。\n' "$phase" >&2
 fi
 rmdir "$lock" 2>/dev/null || true
 exit "$status"
}
trap finish EXIT
trap 'exit 130' INT HUP TERM
mark() { phase=$1; printf '%s\n' "$1" | tee -a "$report"; }
fail() { printf '%s\n' "$*" >&2; exit 1; }
printf '\nD’APRÈS  Studio 39 Integrated  %s (75.2)  FM 44  %s UTC\n' "$ver" "$(date -u '+%Y-%m-%d %H:%M:%S')" >>"$report"
printf '\nD’APRÈS  Studio 39 Integrated  /  %s (75.2)  /  FM 44  /  29 AU + 29 VST3  /  検査合格後、自動で署名しAppleへ公証申請します。\n' "$ver"
echo 'この処理ではプラグインのインストールも一般公開も行いません。電源につなぎ、Macの蓋とターミナルを開いたままお待ちください。'
if command -v caffeinate >/dev/null 2>&1; then caffeinate -i -w "$$" >/dev/null 2>&1 & fi
mark '01  Source integrity'
shasum -a 256 -c SHA256SUMS >/dev/null || fail '展開したファイルが元の内容と異なります。新しい場所に展開し直してください。'
kit=$(shasum -a 256 <SHA256SUMS | awk '{print $1}')
if [[ -e "$zipfile" ]]; then
 echo '同名の出力を保護するため再申請しません。'
 exit 1
fi
# The previous releases used the same per-folder lock. Only inspect sibling Dapres kits.
check_related_kits() {
 local other previous rec
 local older="$HOME/Downloads/Dapres_39_074_Work"
 for rec in "$older/.running" "$older/Dapres-Mac-0.7.4-Source/Native/.dapres-running" "$older/Collection/.collection-running"; do
  if [[ -e "$rec" || -L "$rec" ]]; then
   fail '0.7.4の実行記録が残っています。記録を変更せず、重複申請を避けるために停止しました。'
  fi
 done
 for other in "$PWD"/../Dapres*; do
  [[ -d "$other" && ! -L "$other" && -f "$other/Release.command" ]] || continue
  [[ "$other" -ef "$PWD" ]] && continue
  if [[ -d "$other/.dapres-running" ]]; then
   fail "隣のキットに実行中の記録があります。重複を避けるため開始しません。確認先は ${other##*/} です。README.mdの「重複の防止」をご覧ください。"
  fi
  previous="$other/release-$ver"
  [[ -d "$previous" && ! -L "$previous" && -f "$previous/kit.sha256" && ! -L "$previous/kit.sha256" ]] || continue
  for rec in "$previous"/*/submission; do
   [[ -d "$rec" ]] || continue
   local prior_id
   prior_id=$(cat "$previous/kit.sha256") || fail '隣の申請記録を読み込めません。'
   if [[ "$prior_id" == "$kit" || "$prior_id" == "b7bbc75f85fea018fbf1677fffb71eaa5447c7f233e187e8faf44bb305459e83" || "$prior_id" == "12b92f84f8205b7421345f37d380bf01b0510b2de19985641da6f4499811e10e" || "$prior_id" == "9b6d63f842e2f22fb7d17d68a43a4bec4dd17169077db8107cf089ae0cca7f3b" ]]; then
    fail "同じ統合版の申請記録が ${other##*/} にあります。再送を防ぐため、元のフォルダのRelease.commandから再開してください。"
   fi
   echo "別ビルドの $ver の申請記録が ${other##*/} にあります。提出前にその処理の終了を確認してください。"
   break
  done
 done
 return 0
}
check_related_kits
# Prefer an existing toolchain without changing the machine-wide Xcode selection.
tools_ready() {
 xcrun --sdk macosx --show-sdk-path >/dev/null 2>&1 &&
 xcrun --find notarytool >/dev/null 2>&1 && xcrun --find stapler >/dev/null 2>&1
}
mark '02  Xcode'
if ! tools_ready; then
 if [[ -d /Applications/Xcode.app/Contents/Developer ]]; then export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer; fi
 tools_ready || fail 'XcodeのmacOS SDK、notarytool、staplerが必要です。Xcodeをインストールして一度開き、初期設定後に同じ操作をしてください。https://developer.apple.com/xcode/'
fi
if [[ ! -e "$dest" ]]; then
 mark '03  Universal build and local tests'
 DAPRES_REPORT=1 DAPRES_PREPARE_CMAKE=auto /bin/bash BuildMac.sh
 mark '03  PASS  174/174 plug-in checks at 44.1/48/96 kHz + 5 engine suites + 3 editors'
else
 [[ -d "$dest" && -f "$dest/kit.sha256" && ! -L "$dest/kit.sha256" && $(cat "$dest/kit.sha256") == "$kit" ]] || fail '異なるキットの作業記録です。別の場所で展開してください。'
 mark '03  Resume existing signed candidates'
fi
[[ -x build-mac/DapresProbe && -f build-mac/DapresProbe && ! -L build-mac && ! -L build-mac/DapresProbe ]] ||
 fail '検査用ホストがありません。元の作業フォルダとビルド記録を確認してください。'
mark '04  Developer ID'
ids=$(security find-identity -v)
if [[ -z "$team" ]]; then
 team=$(printf '%s\n' "$ids" | sed -nE 's/.*"Developer ID (Application|Installer): .*\(([A-Z0-9]{10})\)".*/\2/p' | sort -u)
fi
[[ "$team" =~ ^[A-Z0-9]{10}$ ]] || fail '証明書のTeam IDが一意に決まりません。複数ある場合はDAPRES_TEAMで選択できます。'
for kind in Application Installer; do
 printf '%s\n' "$ids" | grep -F "Developer ID $kind: " | grep -F "($team)" >/dev/null || fail "Developer ID $kind と秘密鍵の組を確認してください。"
done
unset ids
if [[ ! -e "$dest" ]]; then
 mark '05  Sign and load staged copies / sign packages'
 staging=$(mktemp -d "$PWD/signing.XXXXXXXX")
 DAPRES_REPORT=1 DAPRES_SIGNED_TEST=1 /bin/bash BuildMac.sh package --team "$team" --out "$staging/candidates"
 printf '%s\n' "$kit" >"$staging/candidates/kit.sha256"
 [[ ! -e "$dest" && ! -L "$dest" ]] || exit 1
 mv "$staging/candidates" "$dest"
 rmdir "$staging"
fi
for p in "${products[@]}"; do
 d="$dest/$p-$ver"
 [[ -f "$d/signed.pkg" && ! -L "$d" && ! -L "$d/signed.pkg" ]] || fail "署名済み候補を確認してください $p"
 [[ $(cat "$d/team.txt") == "$team" && $(cat "$d/filename.txt") == "$p-$ver.pkg" ]] || fail "署名者または製品名を確認してください $p"
 [[ $(cat "$d/signed.sha256") == $(shasum -a 256 <"$d/signed.pkg" | awk '{print $1}') ]] || fail "署名後の変更を検出しました $p"
done
mark '05  PASS  signed candidates 29/29'
# Never capture or print account history or pass a password as an argument.
profile_ok() { xcrun notarytool history --keychain-profile "$1" --output-format plist >/dev/null 2>&1; }
mark '06  Apple notary authentication'
if [[ -z ${DAPRES_PROFILE:-} && -f "$dest/profile.txt" && ! -L "$dest/profile.txt" ]]; then
 profile=$(cat "$dest/profile.txt")
fi
if ! profile_ok "$profile"; then
 echo '保存済みの公証設定で接続できません。新規登録はそのままReturn。既存の設定を使う場合だけプロファイル名を入力してください。'
 IFS= read -r -p '既存の設定名  [新規登録]  ' existing
 if [[ -n "$existing" ]]; then
   profile=$existing
 else
   profile="Dapres-$(date -u +%Y%m%d%H%M%S)-$$"
   echo 'Apple Account → サインインとセキュリティ → アプリ用パスワード  https://account.apple.com/'
   echo '次のAppleのツールでアプリ用パスワードを入力します。通常のパスワードやMacのパスワードは入力しないでください。'
   IFS= read -r -p 'Apple Account のメールアドレス  ' account
   [[ "$account" == ?*@?* && "$account" != -* ]] || fail 'Apple Account を確認してください。'
   xcrun notarytool store-credentials "$profile" --apple-id "$account" --team-id "$team"
   unset account
 fi
 profile_ok "$profile" || fail '公証認証を確認できませんでした。接続状況と入力内容を確認し、同じ操作を繰り返してください。'
fi
[[ -n "$profile" && "$profile" != -* && "$profile" != *[[:cntrl:]]* && ! -L "$dest/profile.txt" ]] || fail 'キーチェーンのプロファイル名が無効です。'
# Store only the validated keychain item name in private release state.
profile_tmp=$(mktemp "$dest/profile.XXXXXXXX")
printf '%s\n' "$profile" >"$profile_tmp"
mv -f "$profile_tmp" "$dest/profile.txt"
# R2: preflight the complete batch *before* the first upload. Keep the existing
# per-package history check as a second check immediately before each request.
checked_file() { [[ -s "$1" && -f "$1" && ! -L "$1" ]]; }
check_receipt() {
  local sub=$1 digest=$2 label=$3 written='' returned=''
  [[ -d "$sub" && ! -L "$sub" ]] && checked_file "$sub/input.sha256" &&
    [[ $(cat "$sub/input.sha256") == "$digest" ]] ||
      fail "$label の申請記録と署名済みファイルが一致しません。追加の送信を停止します。"
  if [[ -e "$sub/id.txt" || -L "$sub/id.txt" ]]; then
    checked_file "$sub/id.txt" && written=$(cat "$sub/id.txt") || fail "$label の受付番号を読めません。"
    [[ -n "$written" ]] || fail "$label の受付番号を確認してください。"
  fi
  if [[ -e "$sub/submit.plist" || -L "$sub/submit.plist" ]]; then
    checked_file "$sub/submit.plist" && returned=$(plutil -extract id raw -o - "$sub/submit.plist" 2>/dev/null) ||
      fail "$label の送信結果が未確定です。履歴の確認が済むまで追加の送信を停止します。"
    [[ -n "$returned" ]] || fail "$label の受付番号を確認してください。"
  fi
  id=${written:-$returned}
  [[ "$id" =~ ^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$ ]] &&
    [[ -z "$returned" || "$(printf %s "$returned" | tr A-F a-f)" == "$(printf %s "$id" | tr A-F a-f)" ]] ||
      fail "$label の受付番号が不明または不一致です。記録を保持し、履歴を確認してください。"
}
mark '06  Check all local receipts before submission'
pending_uploads=0
batch=()
for p in "${products[@]}"; do
  d="$dest/$p-$ver"
  leaf="$p-$ver.pkg"
  id=NEW
  if [[ -e "$d/submission" || -L "$d/submission" ]]; then
    check_receipt "$d/submission" "$(cat "$d/signed.sha256")" "$p"
  else
    pending_uploads=$((pending_uploads+1))
  fi
  if [[ -e "$d/$leaf" || -L "$d/$leaf" || -e "$d/$leaf.sha256" || -L "$d/$leaf.sha256" ]]; then
    [[ "$id" != NEW ]] && checked_file "$d/$leaf" && checked_file "$d/$leaf.sha256" &&
      [[ $(cat "$d/$leaf.sha256") == "$(shasum -a 256 <"$d/$leaf" | awk '{print $1}')  $leaf" ]] ||
      fail "$p の既存成果物と受付記録が揃っていません。追加の送信を停止します。"
  fi
  batch+=("$leaf=$id")
done
if [[ $pending_uploads -gt 0 ]]; then
  if [[ ${DAPRES_BATCH_OWNER:-} == 1 ]]; then
    batch+=("Dapres-Collection-$ver.pkg=NEW")
  fi
  # Only expected public filenames may be returned. Neither account-wide
  # history nor the account identifier is printed or stored on disk.
  conflict=$(xcrun notarytool history --keychain-profile "$profile" --output-format json |
    /usr/bin/perl -MJSON::PP -e '
      use strict; use warnings;
      my (%wanted, %used, %seen);
      for (@ARGV) {
        my ($file, $job) = split /=/, $_, 2;
        exit 2 if exists $wanted{$file};
        $wanted{$file}=lc $job;
        if ($job ne "NEW" && $used{lc $job}++) { print $file; exit 0 }
      }
      my $doc = eval { local $/; decode_json(scalar <STDIN>) };
      exit 2 unless ref($doc) eq "HASH" && ref($doc->{history}) eq "ARRAY";
      for my $e (@{$doc->{history}}) {
        exit 2 unless ref($e) eq "HASH" && defined $e->{name} && !ref($e->{name}) && length($e->{name});
        my $name = $e->{name};
        next unless exists $wanted{$name};
        my $job = $wanted{$name};
        if ($job eq "new" || $seen{$name}++ || lc($e->{id}//"") ne $job ||
            ($e->{status}//"") =~ /^(?:Invalid|Rejected)$/i) { print $name; last }
      }
    ' -- "${batch[@]}") || fail 'Appleの公証履歴を確認できません。新規送信を停止しました。'
  [[ -z "$conflict" ]] || fail "申請履歴または受付記録の重複・不一致を確認してください。新規送信なし。 $conflict"
  mark "06  PASS  batch history checked  ${#batch[@]} names"
fi
if [[ $pending_uploads -gt 0 ]]; then
  check_related_kits
  mark '06  Automatic submission  Studio 39 Integrated / Native 0.7.5 (75.2)'
  printf '\nStudio 39 Integrated  /  Native %s (75.2)  /  これからAppleへ提出するインストーラは %d 件です。\n' "$ver" "$pending_uploads"
  echo 'Appleの公証用です。一般公開はしません。'
fi
# Upload sequentially. Let Apple process all 29 while the local side checks receipts.
i=0
for p in "${products[@]}"; do
 i=$((i+1))
 d="$dest/$p-$ver"
 if [[ ! -e "$d/$p-$ver.pkg" && ! -e "$d/submission" ]]; then
   mark "07  Apple submit  $i/29  $p"
   /bin/bash mac/package.sh submit --out "$d" --profile "$profile"
 fi
done
# Retain accepted packages, resume pending IDs, never upload the same candidate twice.
pending=0
failed=0
attempts=3
if [[ ${DAPRES_BATCH_OWNER:-} == 1 ]]; then attempts=24; fi
for ((round=1;round<=attempts;round++)); do
 pending=0
 for p in "${products[@]}"; do
   d="$dest/$p-$ver"
   [[ ! -e "$d/$p-$ver.pkg" ]] || continue
   mark "08  Apple result and staple  $p  round $round"
   if DAPRES_BATCH_WAIT=1 /bin/bash mac/package.sh resume --out "$d" --profile "$profile"; then
     mark "08  Accepted and verified  $p"
   else
     code=$?
     if [[ $code == 75 ]]; then
       pending=$((pending+1)); mark "08  Pending  $p"
     else
       failed=$((failed+1)); mark "08  Action required  $p"
     fi
   fi
 done
 [[ $pending != 0 && $failed == 0 ]] || break
 if [[ $round -lt 24 && ${DAPRES_BATCH_OWNER:-} == 1 ]]; then sleep 60; fi
done
if [[ $failed != 0 || $pending != 0 ]]; then
 mark "08  Unresolved submissions  action=$failed pending=$pending"
fi
[[ $failed == 0 && $pending == 0 ]] || fail "未完了  確認が必要 $failed 件  Apple審査中 $pending 件。記録済みの提出は同じ操作で照会できます。"
files=()
for p in "${products[@]}"; do
 d="$dest/$p-$ver"
 pkg="$p-$ver.pkg"
 mark "09  Verify  $p"
 /bin/bash mac/package.sh verify --out "$d"
 files+=("$d/$pkg" "$d/$pkg.sha256")
done
[[ ${#files[@]} == 58 ]] || exit 1
mark '09  PASS  29/29 signature + ticket + Gatekeeper + SHA-256'
mark '10  Archive'
[[ ! -e "$zipfile" && ! -L "$zipfile" ]] || fail '既存ZIPは上書きしません。'
temp=$(mktemp -d "$dest/zip.XXXXXXXX")
zip -qj "$temp/release.zip" "${files[@]}"
unzip -tq "$temp/release.zip"
[[ $(unzip -Z1 "$temp/release.zip" | awk 'END{print NR}') == 58 ]] || exit 1
# Pin verified bytes before the atomic link in case of a power failure.
hash=$(shasum -a 256 <"$temp/release.zip" | awk '{print $1}')
[[ ! -L "$dest/archive.sha256" ]] || fail '保存先を確認してください。'
printf '%s\n' "$hash" > "$temp/archive.sha256"
mv -f "$temp/archive.sha256" "$dest/archive.sha256"
ln "$temp/release.zip" "$zipfile"
rm "$temp/release.zip"
rmdir "$temp"

mark "COMPLETE  Dapres-Mac-${ver}-Integrated.zip  SHA-256  $hash"
printf '\n完了  %s\n' "$zipfile"
if [[ -t 1 && ${DAPRES_BATCH_OWNER:-} != 1 ]]; then open -R "$zipfile" >/dev/null 2>&1 || true; fi
