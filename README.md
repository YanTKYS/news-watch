# news-watch

自治体DX・自治体の生成AI活用に関するニュースを集め、日刊ログとAIによる週刊・月刊レビューで振り返るツールです。検索結果のタイトル・URL・説明文を保存し、記事本文は取得しません。

**公開サイト：[自治体DX Watch](https://yantkys.github.io/news-watch/)**

## 閲覧する

- **日刊**：月・日付ごとの新着記事を確認できます。
- **週刊・月刊**：動向のまとめ、自治体実務への示唆、出典を読めます。
- **検索**：日刊の全期間をキーワードで横断検索できます。

閲覧にAPIキーは不要です。AIレビューは元記事の出典とあわせて確認してください。

**月刊レビューの定期自動生成は2026年12月4日から停止しています。** 過去の月刊レビューは閲覧でき、必要な場合のみActionsから手動生成できます。日刊・週刊の自動更新は継続します。

## 収集・生成を始める

1. リポジトリの **Settings → Secrets and variables → Actions** で、日刊収集用の `BRAVE_API_KEY`、週刊生成用の `PLAMO_API_KEY`、月刊生成用の `GEMINI_API_KEY` を登録します。関連性フィルタ用の `JEV_API_KEY` は任意です。
2. **Actions** を有効にし、`Collect news` / `Weekly review` / `Monthly review` の **Run workflow** から必要な処理を実行します。

APIキーの取得先、定期実行、対象期間・再生成の指定、公開設定は[運用手順](docs/operations.md)を参照してください。

## 開発・テスト

Python 3.12とNode.jsを用意し、リポジトリ直下で実行します。テストはAPIキー不要・外部API呼び出しなしです。

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
```

仮想環境やローカル配信の手順も[運用手順](docs/operations.md)にあります。

## ドキュメント

| 文書 | 内容 |
| --- | --- |
| [運用手順](docs/operations.md) | セットアップ、Actions、欠号補完・再生成、障害対応、Pages・ローカル確認 |
| [技術・データ仕様](docs/technical.md) | 検索語・除外・関連性判定、保存形式、検索、レビュー生成と検証 |
| [変更履歴](CHANGELOG.md) | 主要な変更と現在の到達点。バージョン・タグ・Releasesは使っていない |
| [過去の比較実験](docs/operations.md#過去の比較実験poc) | 本番とは独立したPoCの手順と評価（検証当時の記録） |

採否待ちの提案・未完了の作業・実機確認は[GitHub Issues](https://github.com/YanTKYS/news-watch/issues)で管理します。以前の「改善・機能追加案」（`docs/feature-ideas.md`、2026-10-24時点の18提案）は廃止しました。全文は[廃止前のコミット](https://github.com/YanTKYS/news-watch/blob/a4f8589999033024267ddcc9da12a39a34202b57/docs/feature-ideas.md)で参照できます（現行の仕様・予定ではありません）。
