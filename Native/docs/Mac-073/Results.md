# D’APRÈS Studio 39 Integrated　Mac 0.7.3　ビルド73.1

このキットは29機種のAUv2・VST3を作るための開発用ソースです。署名とAppleへの公証申請は、Developer ID証明書と秘密鍵を登録したMacで行います。実機での結果はキット直下の report.txt に記録されます。手順は [README.md](../../README.md) にあります。

## Duetの無音修正と再検査

Macの工程03で無音になったのは、Duetの初期状態と番号0〜3の4組です。DSPの自動選択を表す値 −1 を、ネイティブの呼び出し部分で浮動小数から符号なし整数に直接変換していました。修正前はこの変換で実行時検査がエラーを検出しました。−1 が 0 に変わる変換を再現すると、[独立した比較](Duet-Reference.txt)で無音の5件を含めMacのDuet全33行のピーク値と小数点以下8桁まで一致しました。Macの実バイナリの命令列は未確認です。

整数引数をWebAssemblyと同じ規則で変換するよう、host/dispatch.py と生成物を更新しました。浮動小数用の引数、音源・エフェクトのDSP、プリセット、判定条件を維持しています。今後の無音検出時は状態と機種も表示します。

- Linuxで共通エンジンの[26機種の初期状態と674プログラム](StudioTests.txt)を再検査。700件が既存の参照ログに一致し、無音0件。整数変換の実行時検査も通過しました。Duetの全33行はWebAssemblyの測定値とも一致しました。
- [DuetのMIDI検査](Duet-MIDI.txt) は44.1、48、96 kHzで計15件。ステレオ出力、設定保存と復元、各レートでドラム4組の異なる出力を確認しました。
- 更新後のLinux VST3は[29機種・1,363項目](Duet-Validator.json)を通過し、クラスID 58個は統合版と同じです。[設定復元87件](LinuxProbe.txt)・[ラッパー78件](StudioWrapperTests.txt)の結果は統合版と一致しました。自動申請とビルドの模擬試験も再実行しました。
- 追加の[WebAssembly個別起動試験](Fresh-Reference.txt)では毎回初期化して700条件を確認。単独で発音する条件に合わせてDuetの11・23はA1〜B4を0.2、Mapの0〜3は観測時間を2.3秒にしました。Macの合否判定にはこの補助試験の条件を使いません。再現用コードは[WebAssembly](../../validate/wasm-reference.cjs)と[MIDI](../../validate/duet_modes.py)です。

以下の「統合版での実測」は修正前の記録です。移行、専用エディタ等のうち上記以外の試験は今回再実行していません。修正後のMac実機の成否は、修正を適用したMacの記録で確認してください。

## 引き継ぎと変更範囲

2026年12月30日付の Dapres_Studio39_Integration_Handoff.md に記載された4つのZIPについて、保存ファイルのSHA-256を照合しました。[Integration.json](Integration.json) に入力のハッシュ、変更ファイル一覧、変更前後のハッシュを記録しました。

| 確認対象 | 結果 |
| --- | --- |
| Dapres_39_Mac_073.zip | 元のハッシュ一覧を除く912ファイルを継承。891ファイルはバイト単位で同一、21ファイルを変更、削除0件。音声エンジンと変換済みDSPを保持 |
| Studio39.zip | [全2,266ファイルの内容を照合](Archive39.json)。ソースは Source/Studio39.tar.xz に収録。共通部分の246ファイルも [プラグイン側と一致](Studio39.json) |
| Dapres_37_Mac_071_Fix.zip | host/rt/wasm-rt.h は39原稿と同一。[DarwinTLS.txt](DarwinTLS.txt) で修正前の3件の未解決参照と修正後の一致を再確認 |
| Dapres_Web39_Staging.zip | 差分控えのハッシュ一覧2,272件と内部の配布用Studio39.zipを照合。サイトの変更や再公開は実施していません |

[プログラムの比較](programs.json) では37の666件の機種名・番号・名称・操作項目を保持し、FacetのDUB STAB 8件を加えた674件が38と同じ順序です。[ブラウザ版の38と39の差分](delta38-39.json) も保存しています。674件の対象は共通パネルの26機種です。Frost、Resonance、Inflectionは専用エディタを使用します。

## 統合版での実測

Linux x86_64上でビルドしたVST3とテスト用ホストを使用しました。0.7.3統合版の検査記録はこのフォルダに収録しています。tests/ 以下の記録と docs/ 内の過去の測定結果は開発履歴です。

| 対象 | 確認結果と記録 |
| --- | --- |
| 29機種 | [Steinberg validator](LinuxValidator.json) で各47項目、合計1,363項目が合格。プロセッサとコントローラのクラスID計58個を37・38と照合 |
| サンプルレートと設定復元 | [独立ホスト](LinuxProbe.txt) で44.1、48、96 kHz、各127フレームの87条件。別の[Pedalboard試験](Pedalboard.txt) はブロックサイズを32、127、512に変えて出力と再読込を確認 |
| セッション移行 | [37から39](Upgrade37-39.json)、[38から39](Upgrade38-39.json) とも、48 kHz、127フレームで29機種の既定の出力が一致しました。最大絶対差は0です。編集後の設定読込と再保存後の復元も58件合格しました。37から移行したFacetとAccordは項目が増えたため、再保存時のデータのバイト列は変わります。[37から38](Upgrade37-38.json) も保存。実際のDAWプロジェクトでの全設定の再現までは保証しません |
| 共通エンジン | [674件](StudioTests.txt) の出力に無音0件。[ラッパー78条件](StudioWrapperTests.txt) で入力前の無音と入力後の出力を確認。[入力試験](InputTests.txt) も実施 |
| 専用エンジンと旧パネル | [専用3機種236条件](EngineTests.txt) と [Classic 512条件](ClassicTests.txt)。遅延、バイパス、モード変更、無入力と複数インスタンスを検査 |
| パネル | [Frost](Frost_EditorTests.txt)、[Resonance](Resonance_EditorTests.txt)、[Inflection](Inflection_EditorTests.txt) で75・100・200％の描画、操作と復元を検査。[FacetとAccord](FacetEditor.txt) は別のオフスクリーン試験 |
| 旧版の値の補正 | [初期値の照合](Defaults.json) で、Programが1種類のStrata、Polarity、Logic、Junction、Impact、Referenceは、値の正規化で生じていたNaNを補正。同じIDで有限値0を返し、選択欄を無効化 |

### Frost

- [39通り×3レートの比較](Frost39.json) は0.6.1を基準に、新規状態でのパラメータと出力、保存後の復元が117条件すべてで一致しました。旧版のファイルを開く検査は [旧設定](legacy.json)、[OliverbとStretchの復元70項目](Recall.json)、[Freeze](freeze.json) に分けました。
- [DXバンクの実機能](DX-Host.txt) は3バンクの復元、リセット後の異なる出力、不正なチェックサムの拒否、旧プリセットでのクリアを検査しました。[合成データでの試験](DXBankTests.txt) は、ブラウザ側とC++側で530入力の判定と8,736件の音色表示を比較しました。外部機器への送信は行いません。
- [DX7の画面](FrostDX.png) はテスト用のUser 2を表示しています。Densityと音色選択を双方向に同期し、各バンクの32音色を選べます。Variationを変更するとFactoryへ戻り、読み込んだ3枠は保持します。保存したプロジェクトにユーザーバンクと、Freeze中の一部の録音が含まれる場合があります。

### FacetとAccord

- [Facetの旧設定233件](migration-all.tsv) と [Accordの旧設定49件](AccordMigration.json) は37のVST3保存データで比較し、テスト音声の全サンプルが一致しました。新しい項目は旧設定を開く際に初期化します。
- [38との比較](QA-073.json) ではPadbangers 96件、フィルター12件、DUB STAB 8モデル、Dub Sawの101パターンが一致しました。比較用の短い入力で全音色が聞き分けられるかは判定していません。
- [単一メニュー形式の移行](preview-241.tsv) は試作時の保存形式を模した241件で音声が一致しました。6つの境界値を[独立スクリプト](../../validate/preview_replay.py) でも[再検査](preview-replay.txt) しました。元の試作バイナリや個人のDAWデータは使用していません。ホスト側のオートメーションカーブは自動で書き換えられないため、旧プロジェクトは複製で確認してください。
- [AccordのMPE 1M](Accord.txt) は6音色、3レートでベンド、前のノートへの復帰、CC74、プレッシャー、保存復元を検査。[制御ルール](AccordMPE.txt) も個別に確認しました。

## Macで確定すること

[Mac向け設定](MacSettings.txt) はmacOSを想定したCMakeの模擬生成です。Darwinのオブジェクト検査にはClang 19と最小限の代替ヘッダを使いました。Apple SDKでのリンクと実行はMac側に残ります。ビルド、署名、公証と承認後の処理は [ビルド](buildsim.txt)、[配布処理](pkgsim.txt)、[申請手順](relsim.txt)、[検証](validsim.txt) でオフラインの模擬試験を行いました。

- CMakeは既存のものを優先します。見つからない場合は公式版を自動取得し、SHA-256・署名・Gatekeeperの検証後に使用します。
- 同じ場所に展開した別キットの実行中の記録、または同じ統合版の提出記録があるときは、処理を止めます。別フォルダ階層や別のMacでの作業までは検出できません。
- Release.command は検査、署名、公証認証に成功した後、版番号の入力なしで未提出分をAppleに送信します。Appleが全件を承認し、署名、チケット、Gatekeeper、ハッシュの確認を通った時点で配布用ZIPを生成します。インストールやサイト公開はしません。

実機でのAUv2とVST3、署名とAppleへの提出、インストール後のauval、実際のDAWでのセッション読込は未実施です。一般配布前には対応ソースと権利表記も確認してください。SEQ PLAITS、BRAIDFORGEの一部、Stagesの混在グループ、Yarnsの全レイアウトなど、未移植の範囲は [START.html](../../START.html) に記録しています。

[Appleの公証手順](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)　[Apple Accountのアプリ用パスワード](https://support.apple.com/ja-jp/102654)
