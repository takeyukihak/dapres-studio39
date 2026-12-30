#!/bin/bash
# D’APRÈS • macOS  /  AUv2 + VST3  /  Bash 3.2
set -u
set -o pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=C
unset CDPATH
umask 077

usage() {
    cat <<'HELP'
/bin/bash validate.sh <製品.component> <製品.vst3> [--arch arm64|x86_64|universal|native] [--auval] [--validator /path/to/validator]
標準は arm64、静的検査のみ。実行検査は信頼できるご自身のバイナリに対してだけ指定してください。
HELP
}
fail() { printf '［停止］%s\n' "$*" >&2; exit 1; }
warn() { printf '［注意］%s\n' "$*" >&2; }
bad_args() { usage >&2; exit 2; }
[[ ${1:-} != --help ]] || { usage; exit 0; }
[[ $# -ge 2 && -n $1 && -n $2 ]] || bad_args
au_input=${1%/}
vst_input=${2%/}
shift 2
cpu_req=arm64
run_au=no
validator=
while [[ $# -gt 0 ]]; do
    case "$1" in
        --arch) [[ $# -ge 2 ]] || bad_args; cpu_req=$2; shift 2 ;;
        --auval) run_au=yes; shift ;;
        --validator) [[ $# -ge 2 && $2 == */* ]] || bad_args; validator=$2; shift 2 ;;
        *) bad_args ;;
    esac
done
case "$cpu_req" in arm64|x86_64|universal|native) ;; *) bad_args ;; esac
[[ $(uname -s) == Darwin ]] || fail 'macOS のターミナルから実行してください。'
[[ -x /usr/libexec/PlistBuddy ]] || fail 'PlistBuddy が使えません。'
xcode-select -p >/dev/null 2>&1 || fail 'Xcode または Command Line Tools を先に設定してください。'
for tool in otool lipo nm; do
    xcrun --find "$tool" >/dev/null 2>&1 || fail "$tool が見つかりません。"
done
if [[ -n "$validator" ]]; then
    [[ -f "$validator" && -x "$validator" ]] || fail "validator を実行できません。$validator"
fi
if [[ "$cpu_req" == native ]]; then cpu_req=$(uname -m); fi
work=$(mktemp -d /tmp/dapres-validate.XXXXXXXX) || fail '一時領域の作成に失敗しました。'
trap 'rm -rf -- "$work"' EXIT
trap 'exit 130' HUP INT TERM
plist_read() { /usr/libexec/PlistBuddy -c "Print :$2" "$1" 2>/dev/null; }
field() {
    local value
    value=$(plist_read "$1" "$2") || return 1
    [[ -n "$value" && "$value" != *[[:cntrl:]]* ]] || return 1
    printf '%s' "$value"
}
root_path() {
    [[ "$1" == *."$2" && -d "$1" && ! -L "$1" && "$1" != *[[:cntrl:]]* ]] || return 1
    cd -P -- "$1" && pwd -P
}
au=$(root_path "$au_input" component) || fail '1つ目には .component の実ディレクトリを指定してください。'
vst=$(root_path "$vst_input" vst3) || fail '2つ目には .vst3 の実ディレクトリを指定してください。'
[[ "$au" != "$vst"/* && "$vst" != "$au"/* ]] || fail '一方のバンドルが他方の内部にあります。'

# Resolve one segment at a time. A relative framework symlink is allowed only
# when every hop remains inside the bundle. Never follow an absolute link.
inside() {
    local base=$1 path=$2 part todo item link hops=0 here=$1
    [[ "$path" == "$base"/* && "$path" != *[[:cntrl:]]* ]] || return 1
    todo=${path#"$base"/}
    while [[ -n "$todo" ]]; do
        part=${todo%%/*}
        if [[ "$todo" == */* ]]; then todo=${todo#*/}; else todo=; fi
        case "$part" in
            ''|.) continue ;;
            ..) [[ "$here" != "$base" ]] || return 1; here=${here%/*}; continue ;;
        esac
        item="$here/$part"
        if [[ -L "$item" ]]; then
            hops=$((hops+1)); [[ $hops -lt 40 ]] || return 1
            link=$(readlink "$item" && printf x) || return 1
            link=${link%$'\nx'}
            [[ -n "$link" && "$link" != /* && "$link" != *[[:cntrl:]]* ]] || return 1
            todo="$link/$todo"
        else
            [[ -e "$item" ]] || return 1
            here=$item
        fi
    done
    printf '%s' "$here"
}
tree_check() {
    local base=$1 p
    find -P "$base" -print0 >"$work/tree" || fail "バンドルを列挙できません。$base"
    while IFS= read -r -d '' p; do
        [[ "$p" != *[[:cntrl:]]* ]] || fail 'ファイル名に制御文字があります。'
        if [[ -L "$p" ]]; then
            inside "$base" "$p" >/dev/null && [[ -e "$p" ]] ||
                fail "リンク先が外部、絶対パス、循環、または不明です。$p"
        elif [[ ! -f "$p" && ! -d "$p" ]]; then
            fail "通常ファイルとディレクトリ以外の項目があります。$p"
        fi
    done <"$work/tree"
}
require_arch() {
    case " $1 " in *" $2 "*) ;; *) fail "必要な $2 がありません。$3  /  検出 $1" ;; esac
}
system_path() {
    case "/$1/" in */../*|*/./*) return 1 ;; esac
    case "$1" in /usr/lib/*|/System/Library/*) return 0 ;; *) return 1 ;; esac
}
# Inspect load commands separately for every slice. Parse the trailing offset,
# never split paths on whitespace. The dylib's own LC_ID_DYLIB is not a load.
serial=0
walk_macho() {
    local base=$1 node=$2 cpu=$3 inherited=$4 level=$5 prefix kind val path dep rp archs
    [[ $level -lt 64 ]] || fail "依存階層が深すぎます。$node"
    if grep -Fqx -- "$node" "$work/seen"; then return 0; fi
    printf '%s\n' "$node" >>"$work/seen" || fail '一時メモの書き込みに失敗しました。'
    archs=$(lipo -archs "$node") || fail "Mach-O を読めません。$node"
    require_arch "$archs" "$cpu" "$node"
    serial=$((serial+1)); prefix="$work/$serial"
    otool -arch "$cpu" -hv "$node" >"$prefix.head" || fail "Mach-O ヘッダを取得できません。$node"
    grep -Eq '[[:space:]](MH_)?(BUNDLE|DYLIB)[[:space:]]' "$prefix.head" ||
        fail "BUNDLE / DYLIB の形式を確認できません。$node"
    otool -arch "$cpu" -l "$node" >"$prefix.raw" || fail "ロードコマンドを取得できません。$node"
    awk '
       $1 == "cmd" {cmd=$2}
       cmd == "LC_BUILD_VERSION" && $1 == "platform" {print "platform\t" $2}
       (cmd=="LC_BUILD_VERSION" && $1=="minos") || (cmd=="LC_VERSION_MIN_MACOSX" && $1=="version") {print "min\t" $2}
       cmd ~ /^LC_VERSION_MIN_(IPHONEOS|TVOS|WATCHOS)$/ { print "platform\t" cmd }
       (cmd=="LC_RPATH" && $1=="path") || (cmd ~ /^LC_(LOAD|LOAD_WEAK|REEXPORT|LOAD_UPWARD|LAZY_LOAD)_DYLIB$/ && $1=="name") {
           sub(/^[[:space:]]*(name|path)[[:space:]]+/, "")
           sub(/ \(offset [0-9]+\)$/, "")
           if (length($0) == 0 || $0 ~ /[[:cntrl:]]/) exit 4
           print cmd "\t" $0
       }' "$prefix.raw" >"$prefix.load" || fail "依存名が正しくありません。$node"
    : >"$prefix.rpaths"
    while IFS=$'\t' read -r kind val; do
        case "$kind" in
            platform) case "$val" in 1|macos|MACOS|macOS|MACOSX) ;; *) fail "macOS 以外のプラットフォームです。$val / $node" ;; esac ;;
            min) if [[ $level == 0 ]]; then printf '  %s  最低 macOS %s\n' "$cpu" "$val"; fi ;;
            LC_RPATH)
                case "$val" in
                    @loader_path|@loader_path/*)
                        path="${node%/*}${val#@loader_path}"
                        if rp=$(inside "$base" "$path") && [[ -d "$rp" ]]; then
                            printf '%s\n' "$rp" >>"$prefix.rpaths"
                        else
                            warn "解決できない検索先があります。$val  /  $node"
                        fi ;;
                    @executable_path|@executable_path/*) warn "ホスト依存の検索先です。$val" ;;
                    *) system_path "$val" || fail "バンドル外の検索先があります。$val  /  $node" ;;
                esac ;;
        esac
    done <"$prefix.load"
    if [[ -n "$inherited" ]]; then cat "$inherited" >>"$prefix.rpaths" || fail '検索先を読めません。'; fi
    while IFS=$'\t' read -r kind val; do
        [[ "$kind" == LC_*_DYLIB ]] || continue
        system_path "$val" && continue
        dep=
        case "$val" in
            @loader_path/*)
                dep=$(inside "$base" "${node%/*}/${val#@loader_path/}") || dep= ;;
            @rpath/*)
                while IFS= read -r rp; do
                    if path=$(inside "$base" "$rp/${val#@rpath/}") && [[ -f "$path" ]]; then dep=$path; break; fi
                done <"$prefix.rpaths" ;;
        esac
        [[ -n "$dep" && -f "$dep" ]] || fail "依存先が欠落しているか、バンドル外です。$val  /  $node"
        walk_macho "$base" "$dep" "$cpu" "$prefix.rpaths" "$((level+1))"
    done <"$prefix.load"
}
au_count=0
au_codes=()
au_subs=()
au_makers=()
metadata_au() {
    local info=$1 idx k type sub maker factory version name
    plutil -extract AudioComponents xml1 -o - "$info" >"$work/components.xml" || fail 'AudioComponents がありません。'
    grep -Eq '^[[:space:]]*<array>' "$work/components.xml" || fail 'AudioComponents が配列ではありません。'
    while plist_read "$info" "AudioComponents:$au_count" >/dev/null; do
        idx="AudioComponents:$au_count"
        type=$(field "$info" "$idx:type") || fail "type がありません。$idx"
        sub=$(field "$info" "$idx:subtype") || fail "subtype がありません。$idx"
        maker=$(field "$info" "$idx:manufacturer") || fail "manufacturer がありません。$idx"
        factory=$(field "$info" "$idx:factoryFunction") || fail "factoryFunction がありません。$idx"
        version=$(field "$info" "$idx:version") || fail "version がありません。$idx"
        name=$(field "$info" "$idx:name") || fail "name がありません。$idx"
        for k in "$type" "$sub" "$maker"; do
            [[ ${#k} == 4 && "$k" == *[![:space:]]* && "$k" != *[![:print:]]* ]] || fail "AU コードは表示可能な ASCII 4文字です。$idx / $k"
        done
        [[ "$maker" == *[A-Z]* ]] || fail "メーカーコードに大文字がありません。$maker"
        [[ "$factory" =~ ^[a-zA-Z_][a-zA-Z0-9_]*$ ]] || fail "factoryFunction が不正です。$factory"
        [[ "$version" =~ ^[0-9]+$ && ${#version} -le 10 ]] && (( 10#$version <= 4294967295 )) ||
            fail "AU version が符号なし32ビットの範囲外です。$version"
        plutil -extract "AudioComponents.$au_count.version" xml1 -o - "$info" |
            grep -E '<integer>[0-9]+</integer>' >/dev/null || fail "AU version の型は整数が必要です。$idx"
        if grep -Fqx -- "$type$sub$maker" "$work/triples"; then fail "重複した AU 識別子です。$type / $sub / $maker"; fi
        printf '%s\n' "$type$sub$maker" >>"$work/triples"
        printf '%s\n' "$factory" >>"$work/exports"
        printf '  AU  %s  |  type %s  subtype %s  manufacturer %s  version %s\n' "$name" "$type" "$sub" "$maker" "$version"
        au_codes[$au_count]=$type
        au_subs[$au_count]=$sub
        au_makers[$au_count]=$maker
        au_count=$((au_count+1))
    done
    [[ $au_count -gt 0 ]] || fail 'AudioComponents にエントリがありません。'
}
bundle_check() {
    local base=$1 format=$2 info="$1/Contents/Info.plist" exe bin ident version build cpu archs sym
    printf '\n%s  %s\n' "$format" "${base##*/}"
    tree_check "$base"
    [[ -f "$info" && ! -L "$info" ]] && plutil -lint "$info" >/dev/null || fail "Info.plist が無いか、形式が不正です。$info"
    exe=$(field "$info" CFBundleExecutable) || fail 'CFBundleExecutable がありません。'
    [[ "$exe" != */* && "$exe" != . && "$exe" != .. ]] || fail "実行ファイル名が不正です。$exe"
    bin=$(inside "$base" "$base/Contents/MacOS/$exe") || fail "実行ファイルがありません。$exe"
    [[ -f "$bin" && -x "$bin" && -s "$bin" ]] || fail "実行権限またはファイルの内容を確認してください。$bin"
    ident=$(field "$info" CFBundleIdentifier) || fail 'CFBundleIdentifier がありません。'
    [[ "$ident" =~ ^[A-Za-z0-9-]+([.][A-Za-z0-9-]+)+$ ]] || fail "Bundle ID を確認してください。$ident"
    version=$(field "$info" CFBundleShortVersionString) || fail 'CFBundleShortVersionString がありません。'
    build=$(field "$info" CFBundleVersion) || fail 'CFBundleVersion がありません。'
    [[ "$version" =~ ^[0-9]+([.][0-9]+){0,2}$ ]] || fail "製品版番号を確認してください。$version"
    [[ "$build" =~ ^[0-9]+([.][0-9]+){0,2}((d|a|b|fc)[0-9]+)?$ ]] || fail "ビルド番号を確認してください。$build"
    printf '  %s  /  %s  /  build %s\n' "$ident" "$version" "$build"
    : >"$work/exports"
    if [[ "$format" == AUv2 ]]; then
        au_id=$ident; au_ver=$version; au_build=$build
        : >"$work/triples"
        metadata_au "$info"
    else
        [[ "$ident" != "$au_id" ]] || warn 'AU と VST3 の Bundle ID が同一です。既存プロジェクトとの互換性を確認してください。'
        [[ "$version" == "$au_ver" && "$build" == "$au_build" ]] || fail 'AU と VST3 の製品版番号またはビルド番号が一致しません。'
        printf '%s\n' GetPluginFactory bundleEntry bundleExit >"$work/exports"
    fi
    archs=$(lipo -archs "$bin") || fail "CPU の一覧を読めません。$bin"
    [[ -n "$archs" && "$archs" != *[!a-zA-Z0-9_\ ]* ]] || fail "CPU 名が不正です。$archs"
    printf '  CPU  %s\n' "$archs"
    if [[ "$cpu_req" == universal ]]; then
        require_arch "$archs" arm64 "$bin"
        require_arch "$archs" x86_64 "$bin"
    else require_arch "$archs" "$cpu_req" "$bin"; fi
    for cpu in $archs; do
        : >"$work/seen"
        walk_macho "$base" "$bin" "$cpu" '' 0
        nm -arch "$cpu" -gU "$bin" | awk '{print $NF}' >"$work/symbols" || fail "公開シンボルを読めません。$bin"
        while IFS= read -r sym; do
            grep -Fqx -- "_$sym" "$work/symbols" || fail "公開シンボルがありません。$sym  /  $cpu"
        done <"$work/exports"
    done
}


# auval selects a registered component by OSType, not by bundle path.
# Require one matching install (bundle ID or tuple), byte-compare it first.
registered_match() {
    local f=$1 id i=0 t s m
    [[ -f "$f" ]] || return 1
    id=$(field "$f" CFBundleIdentifier) || id=
    [[ "$id" != "$au_id" ]] || return 0
    while plist_read "$f" "AudioComponents:$i" >/dev/null; do
        t=$(field "$f" "AudioComponents:$i:type") || t=
        s=$(field "$f" "AudioComponents:$i:subtype") || s=
        m=$(field "$f" "AudioComponents:$i:manufacturer") || m=
        if grep -Fqx -- "$t$s$m" "$work/triples"; then return 0; fi
        i=$((i+1))
    done
    return 1
}
validate_installed_au() {
    local folder item candidate= i=0
    command -v auval >/dev/null || fail 'auval が見つかりません。'
    for folder in "$HOME/Library/Audio/Plug-Ins/Components" /Library/Audio/Plug-Ins/Components; do
        [[ -d "$folder" ]] || continue
        find -P "$folder" -iname '*.component' -prune -print0 >"$work/installed" ||
            fail "導入済みの AU を列挙できません。$folder"
        while IFS= read -r -d '' item; do
            if registered_match "$item/Contents/Info.plist"; then
                [[ -z "$candidate" ]] || fail '同じ識別子の AU が複数あるため auval は実行しません。'
                [[ ! -L "$item" ]] || fail "導入済み AU がリンクです。$item"
                candidate=$item
            fi
        done <"$work/installed"
    done
    [[ -n "$candidate" ]] || fail 'この AU が標準の Components フォルダに見つかりません。auval は未実施です。'
    tree_check "$candidate"
    if [[ ! "$candidate" -ef "$au" ]]; then
        diff -qr "$au" "$candidate" || fail '導入済みと指定された AU の内容が異なります。auval は未実施です。'
    fi
    while [[ $i -lt $au_count ]]; do
        printf '\nauval  %s  %s  %s\n' "${au_codes[$i]}" "${au_subs[$i]}" "${au_makers[$i]}"
        if ! auval -v "${au_codes[$i]}" "${au_subs[$i]}" "${au_makers[$i]}" 2>&1 | tee "$work/auval.log"; then
            fail 'auval が失敗しました。'
        fi
        grep -Fq 'AU VALIDATION SUCCEEDED' "$work/auval.log" || fail 'auval の完了メッセージを確認できません。'
        i=$((i+1))
    done
}
bundle_check "$au" AUv2
bundle_check "$vst" VST3
printf '\n［合格］静的検査  /  必須 CPU %s\n' "$cpu_req"
if [[ "$run_au" == yes ]]; then
    validate_installed_au
    printf '［合格］auval\n'
else printf '［未実施］auval\n'; fi
if [[ -n "$validator" ]]; then
    "$validator" "$vst" || fail 'Steinberg validator が失敗しました。'
    printf '［合格］Steinberg validator\n'
else printf '［未実施］Steinberg validator\n'; fi

