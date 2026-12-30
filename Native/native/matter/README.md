# 03 Matter

Takeyuki Hakozaki 制作の [D’APRÈS Studio 30](https://dapres-audio.com/play/imprint30/Studio30.zip) の Matter を C++17 に移植しました。Émilie Gillet による Mutable Instruments Elements の [eurorack f4cfa76](https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86) と [stmlib e3bd7c9](https://github.com/pichenettes/stmlib/tree/e3bd7c9cc00e4364166f9905c0509b6ffd0535ec) を使用しています。各原典ファイルに MIT ライセンスと著作権表示を残しています。

## 音の出し方

Strike、Bow、Blow、Combined の4種類が一つの共鳴体を鳴らします。Alternation は打鍵のたびに Geometry を交互に変えます。初期設定では 0.33 を中心に前後へ 0.108 動き、1打目が 0.222、2打目が 0.438 です。鳴り続けている共鳴体に次の打鍵が作用します。

2026年12月29日の実装では Studio 30 の Studio 13 直接制御に合わせ、16フレームごとに 32 kHz ステレオを処理します。Velocity の平方根に 0.86 を掛けて共鳴体に送る強さを決定します。再打鍵時には必要に応じて1ブロックだけゲートを下げます。離鍵後の余韻は最長8秒で末尾の16ミリ秒をフェードします。内部の補間計算のため Geometry と Exciter の最大値は 0.9995 です。実機の CV、外部音声や校正用パネルはこの移植の対象外です。

## 独立試験

このディレクトリで次を実行します。JUCE は不要です。

```sh
bash tests/run.sh
SANITIZE=1 ASAN_OPTIONS=detect_leaks=0 UBSAN_OPTIONS=halt_on_error=1 bash tests/run.sh
```

Linux 上で全モードを MIDI 55、ベロシティ 1、初期ノブ位置で1秒間測定し、0.25 の弱打時と比較しました。左右の差、ピッチベンド、交互に変わる Geometry、離鍵時の余韻、複数インスタンス、128通りの端点と2,600設定の変調を検査しました。`tests/RESULTS.txt` に数値を収録しています。macOS の DAW 上での動作確認は別途必要です。
