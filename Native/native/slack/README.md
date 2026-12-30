# 17 Resonance / Slack

Takeyuki Hakozaki 制作の [D’APRÈS Studio 30](https://dapres-audio.com/play/imprint30/Studio30.zip) から、2026年12月29日に C++17 へ移植しました。原版の `studio/slack.js` は `reference/` にそのまま収録し、`studio/engine.js` のステレオ合成、直流除去と出力制限を組み合わせました。ライセンスは [GPL-3.0-or-later](https://www.gnu.org/licenses/gpl-3.0.html) です。全文は `COPYING.txt` にあります。

## 実装

48 kHz で板の7モードと金具の4モードを解き、接触時に運動量を伝えます。構造の値を大きくすると隙間が広がります。標準値は構造 0.31、明るさ 0.66、減衰 0.62、位置 0.30 です。直接打撃の4声を順繰りに使い、同じサンプルで届く4音も鳴らせます。離鍵後は自然に減衰します。`reset()` はノブを保ち、音、接触回数とベンドをリセットします。各トラックで個別のインスタンスを使い、音声スレッド上で制御と描画を行います。

## 再検証

このディレクトリで次を実行します。試験用の cpp は独立した実行ファイルにします。

```sh
g++ -std=c++17 -O2 -Wall -Wextra -pedantic -ffp-contract=off SlackTests.cpp -o SlackTests
./SlackTests
node compare.mjs ./SlackTests
```

Linux で原版の直接打撃、4声、浮動小数点処理と比較しました。10条件・504,000ステレオフレームの Float32 最大絶対誤差は 0、21,000回の接触数照合で差は 0 でした。MIDI 52 でベロシティを 0.02、0.52、0.98 に変えると、1秒間の接触は順に 0、32、64 回でした。構造を 1 にすると強打でも 0 回です。30秒の負荷試験ではピーク 0.4267、測定中の C++ new 呼び出しは 0 回でした。詳細は `RESULTS.txt` にあります。

この試験の対象は Slack モデルと出力段です。外部入力、Imprint、ブラウザ版全体、ホストのサンプルレート変換、DAW での動作は別に検証します。
