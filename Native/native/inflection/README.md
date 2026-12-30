# 29 Inflection / Curve

Takeyuki Hakozaki 制作の [D’APRÈS Studio 30](https://dapres-audio.com/play/imprint30/Studio30.zip) に含まれる `studio/inflection-core.js` の Curve を2026年12月29日に C++17 へ移植しました。`reference/` に原版をそのまま収録しています。ライセンスは [GPL-3.0-or-later](https://www.gnu.org/licenses/gpl-3.0.html) です。全文は `COPYING.txt` にあります。

## 実装

`preset(0..3)` で Folds、Breath、Skipping、Across を呼び出せます。`set()` は8点の高さと時刻、アーティキュレーション（0〜1）、テンポ（30〜240 BPM）、基準音（MIDI 30〜54）、音域（0〜24半音）を受け取ります。時刻が交差した場合は左から補正し、0.024〜0.976 に収めて約 0.047 以上の間隔を保ちます。確定値は `t` から読めます。

`segment(x)`、`at(x)`、`gate(x)` は1小節を 0〜1 とした位相 x から区間、曲線の高さとゲートを返します。つながった区間では最高点が音高とアクセントを決めます。`fired` は発音開始の目印、`count` は1周の発音数です。`score()` で32区間の高さの平均値を返します。

## 再検証

このディレクトリで次を実行します。試験用の cpp は独立した実行ファイルにします。

```sh
g++ -std=c++17 -O2 -Wall -Wextra -pedantic -ffp-contract=off CurveTests.cpp -o CurveTests
./CurveTests
node compare.mjs ./CurveTests
```

Linux で4つの初期状態、各プリセットの 0〜100% の101段階、独自の32設定を照合しました。計440設定、462,000位相、1,436,160項目の最大絶対誤差は 3.33×10⁻¹⁶ でした。音高、ゲート、発音開始、分割位置の判定はすべて一致しました。異常値を含む256組も別に検証しました。詳細は `RESULTS.txt` にあります。試験対象は曲線の計算です。ホストの同期処理、音源と表示は別に検証します。
