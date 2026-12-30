# 01 Facet / 02 Alloy

D’APRÈS の [Studio 30](https://dapres-audio.com/play/imprint30/Studio30.zip) から Takeyuki Hakozaki による設定と信号処理を移植しました。発音は Émilie Gillet による Mutable Instruments の実装で、[eurorack f4cfa76](https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86) と [stmlib e3bd7c9](https://github.com/pichenettes/stmlib/tree/e3bd7c9cc00e4364166f9905c0509b6ffd0535ec) を使用しています。各原典の MIT ライセンスと著作権表示は各ファイルに残しています。

## 演奏と変更点

内部出力は 48 kHz、4声です。離鍵後は約 0.22 秒かけて出力を閉じ、次の打鍵には空き声部、放音中の声部、最古の声部の順に割り当てます。各声部が専用の DSP、作業メモリと乱数の状態を持ち、発音・リセット時のヒープ確保はありません。

- Facet は Plaits の24エンジンを原順で収録し、12フレームごとに処理します。初期状態は Additive。Aux width は OUT と AUX の差を左右に振り分け、0 でモノ、0.5 で OUT と AUX に一致します。
- Alloy は Braids の48モデルを原順で収録し、96 kHz の24フレームを隣接2点の平均で 48 kHz へ変換します。初期状態は Swarm。2打目から1打おきに Mirror が Timbre を中央に対して反転させます。出力は左右同一です。FM depth は 0.5 を中心とする両極性で、Rate は 0.1〜7.1 Hz です。

2026年12月29日の移植では Studio 30 の直接パラメーターと工場データを使用しました。実機の入出力端子、ユーザー波形・追加音色バンクや校正用操作は含みません。MIDI のゲート、短いアタック、リリース、ベロシティ、ピッチベンドを追加しました。

同日、Plaits の Waveshaping に Studio 30 同等の折り返しテーブルの参照範囲制限を入れ、Terrain の急な変調時にも正弦波テーブルが扱えるよう負の位相を折り返しました。Braids は Wave line 終端で最終波形を維持し、極端に低い内部音程で遅延計算のシフト幅を制限しています。

## 単体試験

このディレクトリで次を実行します。JUCE は不要です。

```sh
bash tests/run.sh
SANITIZE=1 ASAN_OPTIONS=detect_leaks=0 UBSAN_OPTIONS=halt_on_error=1 bash tests/run.sh
```

`tests/RESULTS.txt` は Linux の実測値です。全72モデルで MIDI 57、ベロシティ 0.87、初期ノブ位置の1秒間を計測しました。別のインスタンスを交互に動かして試料の一致を照合し、全ノブの端点と各モデル500回の高速変調も確認しました。DAW と Apple のホストは別途確認が必要です。
