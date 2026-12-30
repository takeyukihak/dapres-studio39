# 0.1.0　検査記録　2026-12-29

## 実行した検査

| 対象 | 結果 | 条件 |
| --- | --- | --- |
| Linux VST3 3機種 | 各47/47、合計141/141 | Steinberg VST 3.8.1 Plug-in Validator、x86_64。各ログ内の64-bit audio processing非対応は倍精度入出力のことです |
| 外部ホスト | 48/48 | Pedalboard 0.9.26。44.1／48／96 kHz、32／127／512／2048サンプル、ステレオ。パラメータ保存・別個体へ復元時の正規化値の最大誤差は約5.96 × 10⁻⁸ |
| 音声エンジン | 72/72 | 13＋4＋1モード、44.1／48／88.2／96 kHz。固定128と不定長の2個体を比較。GCC 14.2、Clang 19.1.7で実行。GCCのASan・UBSanによる同じ試験で診断なし |
| 画面 | 3機種合格 | Linuxのオフスクリーン描画、75％／100％／200％。13モデル、4エフェクトモード、4プリセット、8点のドラッグ、ホストへの変更通知と復元 |
| Macスクリプト | 模擬試験のみ | 一括処理13件、署名・公証処理29件、静的検査28件。Apple実機や認証サーバでの成功を表す記録ではありません |

### 修正後の再検査

- 初回の公式validatorで既定プログラム名の空欄が報告されたため、Initを設定しました。生成メタデータ内のD’APRÈSの文字化けも修正し、3機種の分類名とメーカー名を確認しました。
- Frostの録音／処理メモリの初期化を修正しました。新規16個体でインパルスと40 msの試験バーストを処理し、同じ入力での最大サンプル差は0でした。150 ms以降の残響ピークはインパルスが0.049890、バーストが0.103210でした。
- サンプルレート変更直後のホスト遅延補正のずれを受け、対象レート内で製品ごとの申告遅延を固定しました。Frostは変更直後と2回目でドライ信号の時間差が0サンプルです。
- Slackの直接打撃とモニターを原版JSと比較し、計504,000ステレオフレームの最大絶対誤差は0でした。Inflectionは440設定・462,000の位相点で曲線等を比較し、最大絶対誤差は3.33 × 10⁻¹⁶でした。原典の全機能やアナログ実機との一致を測った試験は含みません。
- AU／VST3のMac実機での検査、ホストの製品別互換性、負荷の上限、長時間の安定性、Appleの署名と公証は未測定です。Linuxで試したバイナリのハッシュは測定結果の識別用です。Macで作るバイナリとは異なります。

### 開発用識別子

| 機種 | AU type / subtype / maker（設定） | Bundle ID（設定） | VST3 Audio Module Class CID（実測） |
| --- | --- | --- | --- |
| Resonance | aumu / Rs17 / Dapr | com.dapres-audio.resonance | ABCDEF019182FAEB4461707252733137 |
| Frost | aufx / Fr04 / Dapr | com.dapres-audio.frost | ABCDEF019182FAEB4461707246723034 |
| Inflection | aumu / If29 / Dapr | com.dapres-audio.inflection | ABCDEF019182FAEB4461707249663239 |

JUCEの共通製品設定により、同じ機種のAUとVST3は同じBundle IDを使用する設計です。静的検査はこの場合に注意を表示します。上記は今回の試作のために設定した値です。AppleでのID予約、他社製品との衝突の有無、既存の公開版とのセッション互換性は確認していません。公開前に確定し、以後の変更は既存セッションへの影響を検討してください。

## 再現

キット直下から、Linuxの例ではCMake 4.5.2、Ninja、GCC 14.2、X11、FreeType、Fontconfig等のJUCE依存開発パッケージを使用しました。外部ホストの測定には別途PedalboardとNumPyが必要です。validatorのソースリビジョンは validate/README.md にあります。ブラウザ版との比較は native/slack および native/inflection の各READMEを参照してください。

```bash
cmake -S . -B build-linux -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_CXX_FLAGS_RELEASE="-O1 -DNDEBUG" -DDAPRES_UI_TESTS=ON
cmake --build build-linux --parallel 3 --target EngineTests \
  Resonance_VST3 Frost_VST3 Inflection_VST3 \
  Resonance_EditorTests Frost_EditorTests Inflection_EditorTests
build-linux/EngineTests
for p in Resonance Frost Inflection; do
  "build-linux/${p}_EditorTests"
done
python3 validate/host.py build-linux --json results.json
```

measurements/ に各validatorの出力、クラス情報、PedalboardのJSON、DSPと画面の試験結果を保存しました。ログ中のビルド場所は build-linux/ に統一しています。UIの再撮影は機種名_Snapshot ターゲットをビルドし、空の作業フォルダで実行します。
