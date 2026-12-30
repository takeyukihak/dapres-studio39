# 19 Divide・20 Liquid・21 Strata

Takeyuki Hakozaki 制作の [D’APRÈS Studio 30](https://dapres-audio.com/play/imprint30/Studio30.zip) に収録された回路モデルを、2026年12月29日に C++17 へ移植しました。`Filters.h` は 48 kHz 専用のステレオ処理部です。各チャンネルで同じノブ値を用い、フィルターの履歴を独立に保持します。

## 操作と音の経路

各ノブは 0〜1 です。パラメータは左から `set(mode, a, b, c, d, x)` の引数順に並んでいます。

| 製品 | モード | a | b | c | d | x |
|---|---|---|---|---|---|---|
| Divide | 0 Independent、1 Coupled | Cutoff I 0.54 | Resonance I 0.42 | Cutoff II 0.63 | Resonance II 0.46 | Cross FM 0.14 |
| Liquid | 0 2020 / 4-pole、1 2020 / 2-pole、2 Original / v4 | Cutoff 0.55 | Resonance 0.47 | In I gain 0.24 | FM depth 0.50 | Pole blend 0.18 |
| Strata | 0 Equalizer | Low shelf 0.63 | Peak I 0.34 | Peak II 0.74 | High shelf 0.57 | Tilt 0.13 |

- **Divide** は各チャンネルの中で2基のフィルターを並列に駆動し、Main の均等ミックスを使います。Coupled では Cutoff II を 0.5 にすると2基の基準周波数が一致します。Cross FM は前のサンプルの各出力をもう一方のカットオフへ逆符号で送ります。Drive は両方 0.4、Fold は 0 と 0.16、LP・BP・HP 間の位置は 0.08 と 0.43、Routing は 0.5 で固定です。
- **Liquid** は LP VCA 出力を使います。外部CVの代わりに、各チャンネルの入力信号をそのまま同じ側の FM 端子にも接続しました。FM depth は 0.5 で無変調、左右に動かすと極性と深さが変わります。Pole blend は選択した特性からもう一方の傾斜へ移ります。Original / v4 は原版の仕様に沿い、In I gain が効かず、低域出力の極性も反転します。
- **Strata** は下から 90、420、2260、8800 Hz の4帯域を使い、ピークの Q は約 2.63 と 4.17 です。Tilt は低域を最大9 dB下げ、高域を最大9 dB上げます。4つのゲインを 0.5、Tilt を 0、ホストの Output を 1 にすると、処理部の周波数特性はフラットになります。帯域位置、Q、入力パッド、CV応答は原版の初期値で固定しています。

## Studio 30 との違い

`studio/circuits.js` の換算に合わせ、入力振幅 1 を 5 V とし、入力を ±12 V に制限します。回路の主出力を 0.2 倍し、DAW 用の信号へ戻します。原版のモノ入力を左右に1つずつ用意し、試聴用の音源・直流除去・出力圧縮を外しました。**強い共振やブーストで出力が 1 を超えることがあります。** ホスト側のゲインを下げて調整してください。共振の高い設定でも、起動時やリセット後の無入力状態では発振の種となる信号を足しません。外部入力を加えた後は共振が持続することがあります。

パッチベイ、追加CV、別出力、測定値による較正、過負荷ランプは移植の対象外です。モデルは回路資料から導いた近似であり、実機を測定して一致を確認したものではありません。レート変換、バイパス、出力ゲイン、画面、プラグイン形式はこの処理部の外で扱います。

## 再試験

このディレクトリで実行します。比較には Node.js と C++17 コンパイラが必要です。比較用のバイナリはプラグインにリンクしません。

```sh
c++ -std=c++17 -O2 -Wall -Wextra -Wpedantic -ffp-contract=off FiltersTests.cpp -o FiltersTests
./FiltersTests
node compare.mjs ./FiltersTests
```

`reference/` の JS 4ファイル、解説2ファイル、package.json は Studio 30 の原本と同一です。比較用の配線は上記と同じです。入力には単発のインパルスとシード固定の疑似乱数を用います。結果は `RESULTS.txt` にあります。

- Linux x86_64 の GCC 14.2.0 と Node.js 24.24.0 で6モード × 3条件 × 8192フレームを比較しました。147,456ステレオフレームで Float32 最大絶対差は 0 でした。許容差は 0.000002 です。
- 機種ごとに192,000フレームの極端な入力とノブ変更を加え、非有限値の入力も検査しました。最大共振時の初期無音、左右の分離、リセット、左右入れ替え、Strata のフラット設定も確認しました。AddressSanitizer と UndefinedBehaviorSanitizer による独立テストも通過しました。実行環境の制約によりリーク検出は無効にしました。

## 出典とライセンス

プログラムの原版は Studio 30 の `studio/filter-models.js`、`studio/blades-curves.js`、`studio/shelves-model.js` です。ホストスクリプトの条件は原版の `studio/BUILD.txt` にあります。移植したコードと試験には [GPL-3.0-or-later](https://www.gnu.org/licenses/gpl-3.0.html) を適用します。全文はキットの `licenses/GPL-3.txt` にあります。

回路資料は Émilie Gillet / Mutable Instruments の [Blades](https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86/blades/hardware_design)、[Ripples](https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86/ripples/hardware_design)、[Shelves](https://github.com/pichenettes/eurorack/tree/f4cfa7697095a28d292bff758beb51deb49b5a86/shelves/hardware_design) です。ハードウェア設計とその翻案には [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) が適用されます。この独立したソフトウェア研究について、原設計者の推奨を意味するものではありません。
