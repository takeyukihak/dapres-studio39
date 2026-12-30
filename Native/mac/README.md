# Mac版プラグインのビルド、署名と公証

1機種のAUv2とVST3を一つのインストーラにまとめます。新しい版を出すときは製品ごとのパッケージIDを維持し、版番号とビルド番号を更新してください。署名と公証が成功した後も、別のMacでの動作検査とライセンス・ソース提供の確認が必要です。

## 29機種まとめて公証まで行う場合

[キット先頭の手順](../README.md) をお使いください。Release.command がビルド、動作検査、署名、公証、チケットの添付、ZIP作成を続けて実行します。以下は工程別に進める場合の手順です。

## 29機種をまとめてビルド

ZIPを展開し、ターミナルの作業場所を BuildMac.sh と CMakeLists.txt があるフォルダにします。macOS 12以降、XcodeまたはCommand Line Tools、CMake 3.22以降を用意してください。CMakeのmacOS Universal版は CMake.app を「アプリケーション」に置くと検出できます。依存ツールは自動インストールしません。

https://cmake.org/download/

https://developer.apple.com/xcode/resources/

```bash
/bin/bash BuildMac.sh
```

全29機種のAUv2とVST3をUniversal（arm64とx86_64）でビルドし、計58個を静的検査します。続けて起動中のCPU上で音声エンジンの236条件などを検査し、build-mac/EngineTests.txt に記録します。3つのエディタの検査と、生成した58バンドルを3つのサンプルレートで読み込む検査も行います。Appleの署名用認証情報は使いません。出力先は build-mac/各機種名_artefacts/Release 内の AU と VST3 フォルダです。メモリが不足する場合は `DAPRES_JOBS=1 /bin/bash BuildMac.sh` で並列数を下げられます。

## 29機種の署名済み候補を作る

Team IDをログイン中の署名ユーザに合わせ、ビルド成功後に以下を実行します。証明書による署名はこの操作から始まります。

```bash
/bin/bash BuildMac.sh package --team YOURTEAMID
```

29機種を検査後、dist-mac/機種名-版番号/signed.pkg を個別に作成します。公証への提出は自動では行いません。既存の出力を残してやり直す場合は `--out "$PWD/dist-mac-r2"` を追加します。まとめて作成した後、下の1機種用の署名工程は省き、公証に進むときにだけ対象に応じて `OUT="$PWD/dist-mac/Resonance-0.7.3"` などと設定します。

## 1機種だけの事前確認と署名

macOS 12以降、設定済みのXcode、同じTeam IDの有効なDeveloper ID ApplicationとDeveloper ID Installerが必要です。例はキットの最上位から実行します。ビルド先とTeam IDは実際の値に合わせます。出力先は空き容量のあるローカルAPFSの新規フォルダを指定してください。

```bash
TEAM="YOURTEAMID"
BASE="$PWD/build-mac/Resonance_artefacts/Release"
OUT="$PWD/dist-mac/Resonance-0.7.3"
ARGS=(--au "$BASE/AU/Resonance.component" --vst3 "$BASE/VST3/Resonance.vst3"
      --team "$TEAM" --id com.dapres-audio.pkg.resonance --version 0.7.3 --out "$OUT")
/bin/bash mac/package.sh check "${ARGS[@]}"
```

事前確認ではAUとVST3の製品名、CPU、製品版番号とビルド番号、2種類の署名者を照合します。同じ指紋の証明書が重複表示されても1枚として扱います。同じ種類で有効な証明書が複数あり選べない場合は停止します。通常ファイルとフォルダだけで構成された本キット用です。別途署名が必要なフレームワークやシンボリックリンクを含む製品には対応しません。

```bash
/bin/bash mac/package.sh build "${ARGS[@]}"
```

build は check と同じ静的検査を一時コピーに行い、各バンドルにHardened Runtimeとタイムスタンプ付きの署名を付けます。署名時にはAppleの時刻認証サーバと通信します。鍵アクセスはMac上で確認し、パスワードや秘密鍵を共有しないでください。インストール先は /Library/Audio/Plug-Ins/Components と /Library/Audio/Plug-Ins/VST3 です。build はpkgをインストールしません。

出力の signed.pkg は公証前の検査用です。manifest.txt と payload.txt で識別子、バージョン、収録ファイルを確認できます。preflight.txt、codesign.txt、pkg-signature.txt は検査記録です。フォルダごと公開すると作業用ファイルや署名者の情報が含まれるため、公開用ファイルは別に選びます。

## Appleに提出する場合

既存の公証用キーチェーンプロファイルがあれば、その名前を使います。未設定の場合は次の対話操作で登録できます。通常のApple Accountパスワードは入力せず、Apple Account方式の場合はアプリ用パスワードをMac側のプロンプトで入力します。認証情報を引数やスクリプトに書き込みません。

```bash
xcrun notarytool store-credentials "DapresNotary"
```

送信するファイルが上記の signed.pkg であることを確認して実行します。Appleへのアップロードは notarize または submit が行います。submit では提出IDを記録し、resume が承認の確認を引き継ぎます。

```bash
/bin/bash mac/package.sh notarize --out "$OUT" --profile "DapresNotary"
```

承認待ちが15分を超えたとき、または承認後に通信が切れたときは、同じフォルダで状態を照会します。再提出はしません。

```bash
/bin/bash mac/package.sh resume --out "$OUT" --profile "DapresNotary"
```

提出IDを記録する前に切断された場合は、`xcrun notarytool history --keychain-profile "DapresNotary"` で提出を照合してから、resume の末尾に `--submission UUID` を追加します。拒否された場合は submission/check.*/notary.json の issues を確認し、修正後は別フォルダでビルドします。誤って別の提出を指定しても、公証ログのSHA-256と原本が一致するまで配布候補を生成しません。

## 最終ファイル

```bash
/bin/bash mac/package.sh verify --out "$OUT"
```

承認後に署名済み原本のコピーに公証チケットを添付し、署名、チケット、Gatekeeperの判定を確認します。出力例は Resonance-0.7.3.pkg と Resonance-0.7.3.pkg.sha256 です。チケット添付でファイルが変わるため、公開用のハッシュは最終ファイルから計算します。

外部への公開は自動化していません。隔離属性が付く通常のダウンロードから別のMacで導入し、validate/README.md に沿って auval とSteinberg validatorを実行してください。DAWでの保存・再読込・音声・オートメーション・アンインストールも別途検証します。

## 開発用の模擬テストと資料

`python3 mac/test/build_mac.py` は一括処理、`python3 mac/test/smoke.py` はAppleの各ツールをテスト専用の一時領域で模擬します。実機の署名、公証、インストールを証明するテストではありません。

https://developer.apple.com/jp/help/account/certificates/create-developer-id-certificates/

https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution

https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution

https://developer.apple.com/documentation/security/resolving-common-notarization-issues
