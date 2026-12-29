# 変更履歴

news-watch の主要な変更と現在の到達点を記録する。使い方・運用は[README](README.md)、仕様は[技術・データ仕様](docs/technical.md)を参照。

## この文書の方針

- **バージョンは付けない。** タグ・GitHub Releases・バージョン番号は使っていない（2026-12-29時点で未作成）。変更は、マージ日（日本時間）を見出しにして新しい順に並べる。日付はマージ済みPRの履歴に基づく。
- 対象はニュース収集・選定、レビュー生成方式、モデル・API、週刊／月刊の運用、閲覧画面の主要な変更。日次のニュース追加（`collect news`）・週次／月次の生成物コミット・軽微な修正・文書の体裁修正は載せない。
- 方式の位置づけを次の語で区別する。
  - **採用**：本番の処理に反映された。
  - **観測のみ**：実装済みだが、収集結果や公開内容を変えない。
  - **検証のみ（未採用）**：独立したPoC・診断で、本番には反映していない。
- PR・Issueの番号は GitHub 上の参照先。履歴で裏付けられない事項は記載しない。
- **更新の運用**：収集・選定・生成方式、モデル・API、週刊／月刊の運用、閲覧画面に関わる主要な変更のPRで、この文書も同時に更新する。

## 現在の到達点（2026-12-29時点）

詳細は[技術・データ仕様](docs/technical.md)と[運用手順](docs/operations.md)を正本とする。

| 項目 | 現在の方式 |
| --- | --- |
| 日刊収集 | Brave Search APIで検索し、除外設定と既知URLの排除を経て`logs/`に保存。Jevによる関連性判定は任意で、未設定・障害時は除外せず保存する |
| 同一話題の検出 | タイトル類似度による候補検出。**観測のみ**で記事は削除・非表示にしない |
| 週刊レビュー | PLaMo `plamo-3.1-prime`（2026-11-03から） |
| 月刊レビュー | **定期生成は停止（2026-12-04から）**。手動実行のみで、Geminiを使う（既定 `gemini-3.8-flash`、`GEMINI_MODEL`で変更可。2026-11号は`gemini-3.6-flash`で生成） |
| 閲覧 | GitHub Pagesの静的サイト「自治体DX Watch」。日刊・週刊・月刊、日刊の全期間検索、URLによる表示状態の復元 |
| 未採用の検証 | Sarashina（GitHub ActionsからのAPI呼び出しがHTTP 403） |

## 2026-12-13

- **閲覧**：週刊・月刊レビューの読み方を整えた。明朝体の本文・1行約36字・行間2倍・段落間1行分、配色の変更、既存の見出し・出典へ移動する一覧を追加した。記事内容・生成・データは変更していない。（[Issue #43](https://github.com/YanTKYS/news-watch/issues/43)）

## 2026-12-04

- **月刊の運用**：月刊レビューの定期自動生成を停止し、手動実行のみにした。障害が続いているためではなく、利用価値を踏まえた判断。過去の月刊レビュー・閲覧画面・生成処理は残し、日刊・週刊の定期実行は変えていない。（[PR #42][pr42]、[Issue #41][issue41]）

## 2026-11-08

- **閲覧**：表示状態をURLと履歴で復元できるようにした。日刊の月・並び順・検索語はクエリ、週刊・月刊は既存の`#weekly/…`・`#monthly/…`で表す。加えて、「さらに表示」後のフォーカス移動、読み込み失敗時の「再試行」、長い説明文の展開、公開日と取得日のラベル表示を追加した。（[PR #37][pr37]、[Issue #36][issue36]）

## 2026-11-01〜11-03　週刊レビューをPLaMoへ切り替え

- **2026-11-03｜採用**：週刊レビューの本番生成をGeminiからPLaMo 3.1 Primeへ切り替えた。月刊はGeminiのまま。W43・W44の欠号を補完した。（[PR #34][pr34]、[Issue #33][issue33]）
  - 採用は、W43の比較でGemini・PLaMoの両方が成功した直後にGemini本番実行が503で失敗したため、生成を復旧する運用判断によるもの。文章品質や費用の優劣、長期の可用性を確定したものではない。（[PR #35][pr35]）
- **2026-11-02｜検証のみ**：W43の26記事を固定入力とし、Gemini 3.6 FlashとPLaMo 3.1 Primeを1回のActionsで実行・比較する独立PoCを追加した。両モデルとも構造・出典ID検証に成功した。（[PR #30][pr30]、[PR #32][pr32]、[Issue #29][issue29]、[Issue #31][issue31]、[比較記録](experiments/w43-api-compare/evaluation.md)）
- **2026-11-01｜採用**：月刊レビューの定期起動を毎月1〜3日に変更し、起動が欠けても補完できるようにした（作成済みならAPIを呼ばず終了）。（[PR #28][pr28]、[Issue #27][issue27]）

## 2026-10-28〜10-29　モデル・API検証と文書整理

- **2026-10-29｜検証のみ（未採用）**：Sarashina 3.2（`sarashina3.2-mini-thinking`）にGitHub Actionsから接続できるかを再検証した。旧モデルと同様にHTTP 403で、品質比較には進まず、採用しなかった。403の原因は特定していない。（[PR #25][pr25]、[PR #26][pr26]、[Issue #24][issue24]、[検証記録](experiments/sarashina-20261029/evaluation.md)）
- **2026-10-29**：READMEを簡潔にし、運用手順と技術仕様を`docs/`へ分離した。（[PR #23][pr23]、[Issue #22][issue22]）
- **2026-10-28｜検証のみ（未採用）**：W42の15記事で、PLaMo 3.1 Primeを週刊レビュー生成に使えるか比較した。構造化出力・出典検証に適合したが、この時点では本番を変更せずGeminiを維持した。（[PR #20][pr20]、[PR #21][pr21]、[Issue #19][issue19]、[評価記録](experiments/plamo-w42/evaluation.md)）

## 2026-10-24

- UI・機能追加・運用改善の案を[改善・機能追加案](https://github.com/YanTKYS/news-watch/blob/a4f8589999033024267ddcc9da12a39a34202b57/docs/feature-ideas.md)に整理した。実装済み機能ではなく提案の文書。（[PR #18][pr18]）
  - この文書は後に廃止し、提案の管理をGitHub Issuesへ移した。リンク先は廃止前のコミット。（[Issue #49][issue49]）

## 2026-10-17〜10-20　週刊・月刊レビューと検索の追加

- **2026-10-20｜採用**：週刊レビューで、Gemini APIの一時エラー時に限り1回だけ再試行し、生成済みでない直近4週のうち最も古い週を1回に1週だけ補完するようにした。Actionsの実行サマリーも出力する（週刊・月刊）。（[PR #17][pr17]）
- **2026-10-18**：サイト名を「自治体DX Watch」に変更した。（[PR #16][pr16]）
- **2026-10-17｜採用**：日刊ログの全期間キーワード検索を追加した。ヘッダー操作部のレイアウトも調整した。（[PR #14][pr14]、[PR #15][pr15]）
- **2026-10-17｜採用**：月刊レビューを追加し、週刊・月刊の保存先を`reviews/`に統合した。画面に日刊／週刊／月刊の切り替えを追加した。（[PR #13][pr13]）
- **2026-10-17｜採用**：週刊レビューの生成APIをSarashinaからGeminiへ移行した。移行時の既定モデルは`gemini-2.5-flash`で、同日のPR #13で`gemini-3.8-flash`に変更した。Sarashinaの診断機能は削除した。（[PR #12][pr12]）
- **2026-10-17｜検証のみ**：Sarashina APIのHTTP 403の原因切り分けのため診断機能を追加した。原因は特定できず、PR #12で削除した。（[PR #11][pr11]、[検証記録](experiments/sarashina-20261029/evaluation.md)）
- **2026-10-17｜採用**：AIによる週刊レビューの生成を追加した。当初は`sarashina3-mini`のAPIを使う実装で、画面の日刊／週刊切り替え、`data/weeks.json`、faviconも追加した。（[PR #10][pr10]）

## 2026-10-12

- **観測のみ**：同一話題の重複候補をタイトル類似度で検出する機能を追加した。Actionsログに候補を表示するだけで、記事は削除せずすべて保存する。2026-11-29時点でも観測のみ。（[PR #8][pr8]）
- **閲覧**：ニュース一覧の装飾を整理し、落ち着いた編集デザインにした。（[PR #9][pr9]）

## 2026-10-01

- **採用**：記事カードをレスポンシブなグリッド表示にし、メタ情報の簡潔化と最新日の表示を行った。（[PR #7][pr7]）
- **採用**：Jevによる記事の関連性フィルタを追加した。失敗時・未設定時は除外しない方式（fail-open）で、1実行あたり最大20リクエスト。同じPRで、モデル指定を`jev-latest`にし、非関連と判定したURLを7日間再判定しないキャッシュを加えた。（[PR #6][pr6]）
- **閲覧**：日付の折りたたみ、並び順の切り替え、長い説明文の省略表示を追加した。（[PR #5][pr5]）
- **閲覧**：GitHub Pagesの閲覧画面と、月一覧`months.json`の自動生成を追加した。（[PR #4][pr4]）
- **採用**：除外ドメインと転載URLパターンによる軽量な除外フィルタを追加した。（[PR #3][pr3]）
- **採用**：検索語を引用符による完全一致に見直し、7件から5件に絞った。（[PR #2][pr2]）

## 2026-09-30　初期構築

- リポジトリを作成し、Brave Search APIで自治体DX・生成AI活用の新着記事を収集して月別のMarkdownログに保存する収集処理を追加した。日本語検索を指定する。（[PR #1][pr1]）

[pr1]: https://github.com/YanTKYS/news-watch/pull/1
[pr2]: https://github.com/YanTKYS/news-watch/pull/2
[pr3]: https://github.com/YanTKYS/news-watch/pull/3
[pr4]: https://github.com/YanTKYS/news-watch/pull/4
[pr5]: https://github.com/YanTKYS/news-watch/pull/5
[pr6]: https://github.com/YanTKYS/news-watch/pull/6
[pr7]: https://github.com/YanTKYS/news-watch/pull/7
[pr8]: https://github.com/YanTKYS/news-watch/pull/8
[pr9]: https://github.com/YanTKYS/news-watch/pull/9
[pr10]: https://github.com/YanTKYS/news-watch/pull/10
[pr11]: https://github.com/YanTKYS/news-watch/pull/11
[pr12]: https://github.com/YanTKYS/news-watch/pull/12
[pr13]: https://github.com/YanTKYS/news-watch/pull/13
[pr14]: https://github.com/YanTKYS/news-watch/pull/14
[pr15]: https://github.com/YanTKYS/news-watch/pull/15
[pr16]: https://github.com/YanTKYS/news-watch/pull/16
[pr17]: https://github.com/YanTKYS/news-watch/pull/17
[pr18]: https://github.com/YanTKYS/news-watch/pull/18
[pr20]: https://github.com/YanTKYS/news-watch/pull/20
[pr21]: https://github.com/YanTKYS/news-watch/pull/21
[pr23]: https://github.com/YanTKYS/news-watch/pull/23
[pr25]: https://github.com/YanTKYS/news-watch/pull/25
[pr26]: https://github.com/YanTKYS/news-watch/pull/26
[pr28]: https://github.com/YanTKYS/news-watch/pull/28
[pr30]: https://github.com/YanTKYS/news-watch/pull/30
[pr32]: https://github.com/YanTKYS/news-watch/pull/32
[pr34]: https://github.com/YanTKYS/news-watch/pull/34
[pr35]: https://github.com/YanTKYS/news-watch/pull/35
[pr37]: https://github.com/YanTKYS/news-watch/pull/37
[pr42]: https://github.com/YanTKYS/news-watch/pull/42
[issue19]: https://github.com/YanTKYS/news-watch/issues/19
[issue22]: https://github.com/YanTKYS/news-watch/issues/22
[issue24]: https://github.com/YanTKYS/news-watch/issues/24
[issue27]: https://github.com/YanTKYS/news-watch/issues/27
[issue29]: https://github.com/YanTKYS/news-watch/issues/29
[issue31]: https://github.com/YanTKYS/news-watch/issues/31
[issue33]: https://github.com/YanTKYS/news-watch/issues/33
[issue36]: https://github.com/YanTKYS/news-watch/issues/36
[issue41]: https://github.com/YanTKYS/news-watch/issues/41
[issue49]: https://github.com/YanTKYS/news-watch/issues/49
