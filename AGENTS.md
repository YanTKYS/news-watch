# AGENTS.md

news-watch（自治体DX・生成AI活用ニュースの収集と、AIによる週刊・月刊レビューの静的サイト）を開発するエージェント向けの最低限のルールです。仕様・運用の正本は [README](README.md)、[運用手順](docs/operations.md)、[技術・データ仕様](docs/technical.md) です。ここには重複して書きません。

## 定期実行の区別

- 定期自動実行は**日刊（`Collect news`）と週刊（`Weekly review`）のみ**です。
- **月刊（`Monthly review`）は2026年12月4日から定期生成を停止**し、`workflow_dispatch`（手動実行）のみです。指示なく `schedule` を復活させません。
- 週刊は `plamo-3.1-prime` 固定、月刊はGeminiです。別モデルへの自動切り替えやモデルの混用を入れません。

## データの扱い

- `logs/` の日刊ログが正本です。`data/search-index.json`、`data/months.json`、`data/weeks.json`、`data/review-months.json` や週刊・月刊のレビューは派生・生成物です。手で書き換えず、スクリプトで再生成します。`data/seen.json` と `logs/` を削除・初期化しません。
- 保存するのは検索結果のタイトル・URL・説明文などだけです。**記事本文を取得・保存・公開しません。** 元記事の転載や、外部由来テキストの `innerHTML` への流し込みもしません。
- APIキー等の秘密情報をコード・設定・ログ・Issue・PRに書きません。Secretを使うワークフローに、`schedule` / `workflow_dispatch` 以外（`pull_request` 等）のトリガーを追加しません。
- Brave・Jev・PLaMo・Gemini の実API呼び出し、ワークフローの実行、`regenerate` / `--force` による再生成は、指示がない限り行いません。テストはAPIキー不要・外部API呼び出しなしです。

## 文書の扱い

- 現行の仕様・運用は用途別の既存文書、変更履歴は [CHANGELOG.md](CHANGELOG.md)、採否待ち・未完了・実機確認は GitHub Issues を正本とします。候補一覧の文書を新設せず、同じ説明を複数の文書に書きません。
- 検索語・除外・生成方式などを変えるときは、該当する [技術仕様](docs/technical.md) / [運用手順](docs/operations.md) も更新し、廃止した機能や完了した一時手順の記述を除きます。
- 一時的な調査・評価は Issue / PR に記録します。再現性や証跡にファイルが必要な場合だけ、現行仕様と分けて `experiments/` 等に置きます。過去の調査日・結果・根拠は、現在の仕様に合わせて書き換えません。

## 進め方

- Issueの範囲を守り、要件外の再設計・過剰なテスト・ルールの追加をしません。
- 主要な変更（収集・選定・生成方式、モデル・API、週刊／月刊の運用、閲覧画面）は [CHANGELOG.md](CHANGELOG.md) の方針に従って同じPRで追記します（マージ日の見出し、新しい日付が上）。
- コード変更は `python -m unittest discover -s tests -v` で確認します。実APIやActionsで確認できていない事項は、PRに明記します。
- PRを作成し、自分ではマージせずレビューを待ちます。
- `AGENTS.md` はサイトの機能・配備の対象ではありません。`index.html` 等から参照しません。
