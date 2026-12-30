# Mac版AUv2とVST3の検査

署名する前に、同じ製品の2形式を一組として調べます。対象はmacOSと、設定済みのXcodeまたはCommand Line Toolsです。下の例はキットの最上位フォルダから実行します。パスは実際のファイルの場所に置き換えてください。

```bash
/bin/bash validate/validate.sh "/path/Resonance.component" "/path/Resonance.vst3"
```

標準では arm64 が必要です。末尾の `--arch universal` で arm64 と x86_64 の両方、`--arch x86_64` で Intel、`--arch native` で実行中のシェルのCPUを必須とします。バイナリに含まれるほかのCPUも静的検査します。

- バンドルの構造・実行権限、Info.plist、Bundle ID、製品版番号とビルド番号の一致を調べます。AUとVST3で共通のBundle IDを使っている場合は注意を表示します。
- AU の各項目について type、subtype、manufacturer、version、name、factoryFunction を取り出し、同一バンドル内の識別子の重複と関数の公開を確認します。VST3 は GetPluginFactory、bundleEntry、bundleExit を確認します。
- シンボリックリンクと、各CPUのロードコマンドを調べます。バンドル内の相対リンク、@loader_path と @rpath の依存関係をたどります。外部ライブラリへの依存、参照切れ、必要なCPUの不足は停止条件です。弱い参照も対象です。システムの /usr/lib と /System/Library は共有キャッシュを考慮し、個別の存在確認を省きます。
- 終了コードは合格が 0、検査の失敗が 1、指定方法の誤りが 2 です。表示が「未実施」のテストは合格件数に含めません。

## 必要に応じて実行する検査

下記オプションはプラグインのコードを実際に読み込みます。自分でビルドした信頼できるファイルに対して指定してください。検査ツールはプラグインをインストールせず、署名やキーチェーンも変更しません。実行したプラグインやOSがキャッシュなどを作成することはあります。

```bash
/bin/bash validate/validate.sh "/Library/Audio/Plug-Ins/Components/Resonance.component" \
  "/Library/Audio/Plug-Ins/VST3/Resonance.vst3" \
  --auval --validator "/path/to/validator"
```

- `--auval` は署名済み候補をテスト機に導入した後に使います。ユーザおよびシステムの Library/Audio/Plug-Ins/Components で一致するAUが1件あり、指定した内容と同じ場合だけ、登録済みの識別子で auval を実行します。AUの登録キャッシュが古いと判定に影響するため、古い版と併存させないでください。
- `--validator` ではSteinbergのMac版validator実行ファイルを指定します。ビルド直後のVST3に対して単独でも使えます。上の2オプションはそれぞれ独立しています。

実行検査で動くCPUは各ホストによって決まります。IntelとApple Siliconの両方を対象にする場合は各環境で検査してください。これらの検査はDAWでの音質、GUI、保存・復元、オートメーション、コード署名、公証、権利処理を保証しません。間接読み込み、実ホストの検索先、およびロード時にしか分からないシンボルの問題は別途実機で確認します。

## VST3のオフライン再生試験

`host.py` はビルド後の各製品を別プロセスで読み込みます。LinuxではPython 3.12、NumPy 2.6.0、Pedalboard 0.9.26 の組み合わせを試験に使用しています。ご自身がビルドしたVST3だけを指定してください。下の例はキットの `BuildMac.sh` で作成した `build-mac` を使う場合です。

```bash
python3 validate/host.py build-mac --json host-results.json
```

1製品だけの場合は `--product Frost` などを追加します。`--json` は省略できます。既存の結果ファイルを上書きしません。CMake の構成は標準で Release です。必要に応じて `--config Debug` などを指定します。

- 44.1、48、96 kHz と 32、127、512、2048 フレームの組み合わせでステレオ1秒ずつ処理します。出力の長さ、非有限値、左右の発音、サンプルピークを検査します。ピークは試験入力に対して 1.0001 を上限とし、真のピークやほかの入力での最大音量は測定していません。
- 音源はMIDIなしの状態と、単音の強弱を調べます。Resonance は発音開始の手前までの無音と強弱に応じた出力差を検査します。Inflection はホストの再生でも発音するため、MIDIなしの出力は記録にとどめます。
- ホストに報告される遅延はこの版の設定で音源が32、Frost が160サンプルです。同じインスタンスでレートを切り替え、Frost の原音が切り替え直後と再試行の両方で指定時刻に一致するかを調べます。実際のDAWの遅延補正はその環境で確認してください。
- Frost では無入力、単一インパルス、40 msの疑似乱数バーストを入力します。どちらの試験信号も100 msから始め、150 ms以降に残響があることを確認します。この版ではグレインの乱数シードが固定のため、新規インスタンス16個で同じ操作を行い、最大サンプル差が 0.000001 以内かを確認します。
- 同一プロセス内に2つのインスタンスを開き、一方のパラメータを変えた時に他方の設定が変わらないことを確認します。保存した状態を他方へ読み込み、正規化値の誤差が 0.0001 以内かを調べます。DAWのプロジェクトファイルでの復元、同時並列再生、GUI操作、AUは別途確認します。

処理音は保存しません。JSONには環境、試験名、失敗内容、測定値、バイナリのSHA-256を記録します。全件合格で終了コード 0、失敗・タイムアウト・読み込み不能は 1 です。

## テストと資料

`python3 validate/tests/smoke.py` はPython 3を使った開発向けの合成試験です。テスト専用の一時コピー上でmacOSコマンドの応答を模擬します。実機での検証は上記の別工程です。

https://developer.apple.com/documentation/audiotoolbox/audio-components

https://developer.apple.com/library/archive/documentation/MusicAudio/Conceptual/AudioUnitProgrammingGuide/AudioUnitDevelopmentFundamentals/AudioUnitDevelopmentFundamentals.html

https://steinbergmedia.github.io/vst3_dev_portal/pages/Technical%2BDocumentation/VST%2BModule%2BArchitecture/Index.html

https://steinbergmedia.github.io/vst3_dev_portal/pages/What%2Bis%2Bthe%2BVST%2B3%2BSDK/Validator.html

## Linuxで使用したSteinberg validator

Linux用のVST3を検査するため、以下のSteinberg公式ソースを組み合わせて Linux x86_64 用の VST 3.8.1 Plug-in Validator をビルドしました。ツール自体の自己試験は51件すべて合格しました。製品の検査結果は別に扱います。Linux版の実行ファイルはキットに含めていません。

| 配置 | ソースと使用したコミット |
| --- | --- |
| vst3sdk | https://github.com/steinbergmedia/vst3sdk/tree/3cdf9ca5d1f5b1b21e0a86832aa4abe55607bd96 |
| vst3sdk/base | https://github.com/steinbergmedia/vst3_base/tree/fcf9da0bd27a16f7f03773a3a39822f28f5c8477 |
| vst3sdk/cmake | https://github.com/steinbergmedia/vst3_cmake/tree/054c9143cbb8d47fc4694e473f2ee3b4d951a8f5 |
| vst3sdk/pluginterfaces | https://github.com/steinbergmedia/vst3_pluginterfaces/tree/4f547e8e102b47de4a8b8aaf343c73b700786372 |
| vst3sdk/public.sdk | https://github.com/steinbergmedia/vst3_public_sdk/tree/586dc5e6c8012c3e4b01c79389375cbe96bdb1da |

上の構成でソースを展開し、CMake 3.25以降、Ninja、C++17対応のコンパイラが使える作業ディレクトリで実行します。手元の検証環境はGCC 14.2.0です。

```bash
cmake -G Ninja -S vst3sdk -B build -DCMAKE_BUILD_TYPE=Release \
   -DSMTG_ENABLE_VSTGUI_SUPPORT=OFF -DSMTG_ENABLE_VST3_PLUGIN_EXAMPLES=OFF \
   -DSMTG_ENABLE_VST3_HOSTING_EXAMPLES=OFF -DSMTG_CREATE_PLUGIN_LINK=OFF
cmake --build build --target validator --parallel 2
build/bin/Release/validator -selftest
build/bin/Release/validator "/path/to/Resonance.vst3"
```
