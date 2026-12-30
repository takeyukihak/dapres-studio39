# D’APRÈS Native 07　0.7.0　/　Studio 36

2026年12月30日。Mac用ビルドキットの検証記録です。署名用Macでは、キット直下のRelease.commandがビルド・検査・署名・公証を行い、report.txtに進捗を記録します。Appleの署名、公証、実機での動作結果はこのZIPには含まれていません。

## 収録範囲と比較の基準

- Dapres_Native_07.zip のSHA-256は `6beaf1a21c27478ff1e9bf6ed90ed12ff75c702248e99ce6077910f4c04370f6` です。native、host、third_party、licensesの全780ファイルはオリジナルと同じです。制作中のソースを保持し、ビルド、検査、署名、公証の処理とガイドを更新しました。既存のエディタテストはtests/Native07EditorTests.cppに保存し、実行側ではFrostの互換性を検査するテストを採用しました。
- Studio36.zip のSHA-256は `d18956286980f6654393ffc1c0812033c1267fac0c6c75b1be85be9e78332181` です。元ZIPと同じ内容です。host/studio内の245ファイルと元ZIPで該当するファイルの照合結果はStudio36.jsonにあります。ブラウザ版の全機能がDAW版に移植されたことを意味しません。機種別の範囲はSTART.htmlとUPDATE.mdに記載しています。
- 追加26機種のプログラムは、06.1の全502件の番号・名称・コントロールを維持し、Alloyに57件、Scatterに5件、Foldに6件が追加されました。programs.jsonに追加の全行を収録しました。古いセッションに記録した正規化値が同じでも選択先がずれる可能性があります。
- 今後のStudioとの比較に使えるvalidate/compare_studio.pyを追加しました。アーカイブを展開せずファイル単位で照合します。delta34-36.jsonはStudio 34と36の差、delta36.jsonはStudio 36の同一性を確認した結果です。差が出た箇所をもとにネイティブ版の移植や再生成の要否を確認できます。

## Linux x86_64での動作検査

GCC 14、CMake 4.5.2、Ninja、Release、-O1、JUCE 8.0.12。標準29機種を DAPRES_CLASSIC=OFF でビルドしました。各試験の対象が一部重複するため、件数の総和は示していません。

| 検査内容 | 結果 | 記録 |
|---|---|---|
| Steinberg VST3 validator | 29機種各47項目、1,363件合格。コンポーネントとコントローラ計58個のIDが一致、重複なし | LinuxValidator.json |
| VST3を個別プロセスで読み込み、MIDI・音声・保存復元を確認 | 44.1 / 48 / 96 kHz、127フレームで87件合格。既定と異なる出力設定を復元 | LinuxProbe.txt |
| Pedalboardからの再生と別個体への設定復元 | 29機種。44.1 / 48 / 96 kHzと32 / 127 / 512フレームの組み合わせ | Pedalboard.txt |
| Frostの06.1と07を比較 | 39モード×3レート。117件で波形のハッシュと設定が一致し、保存と別個体への復元も合格 | Frost39.json |
| Frostの互換性 | OriginalのScan 18件、SP Oliverb・Stretch 70件。Freeze録音の3モードとSpectralの対象外動作を確認 | legacy.json、Recall.json、freeze.json |
| Frost、Resonance、Inflection | 音声エンジン236件、エディタ3機種の表示と設定の復元に合格 | EngineTests.txt、各機種の_EditorTests.txt |
| Classic関連の内部処理 | 512件合格。旧パネル8機種の個別プラグイン配布を含みません | ClassicTests.txt |
| 追加26機種 | 570プログラム、ホスト接続78件、入力への応答87件に合格 | StudioTests.txt、StudioWrapperTests.txt、InputTests.txt |

## Mac向けの事前検査

MacSettings.txtはDarwin向けの構成をLinux上で模擬生成した記録です。標準版の58バンドルと切替8機種について、情報ファイル、識別子、ビルド対象、ライセンスの組み込み予定を確認しました。buildsim.txt、validsim.txt、pkgsim.txt、relsim.txtはAppleのサービスと署名用コマンドを代替した試験です。発行済み証明書の重複表示、署名後の動作検査、提出IDによる再開、却下や破損時の出力抑止、配布ZIPの収録内容を検査しました。

実際のMacでは、生成された各プラグインの両CPUの構造と、実行中のCPUでの音声処理を確認します。署名後の各プラグインを48 kHzで再度検査します。インストール後のauval、各DAWでの負荷、実プロジェクトでの再現は別途確認が必要です。
