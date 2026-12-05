---
name: i18n-diagnostics
description: Antigravity の日本語化状態の確認、アップストリーム更新への追従、翻訳漏れの診断、辞書エントリの追加・検証を行う際に使用します。
---

# ローカライズ保守・診断ガイド

まず既存の `antigravity-japanese` リポジトリを特定し、リポジトリのルートディレクトリで以下のコマンドを実行してください。

## 状態確認とドリフト検出

- `node cli.js status`: デスクトップクライアント、バックアップ、および日本語化パッチの状態を確認します。
- `node cli.js status:vscode`: インストール済みの VS Code 拡張機能の状態を確認します。
- `npm run scan:drift -- <公式フロントエンド-bundle.js> --report <report.json>`: 明示されたフロントエンドスクリプトから未翻訳候補を解析します。

## 修正と検証

`dict/src/` 配下の階層化された辞書ファイルを編集した後、`npm run build:dict` を実行して `dist/ja.bundle.json` と `dict/ja.json` を再ビルドします。その後、`npm test` および `npm run audit` を実行して整合性を確認してください。

ブランド名、モデル名、コード領域、ターミナル出力、編集可能なコンテンツ、ユーザーデータは翻訳から保護してください。UI の短いラベルには完全一致（exact）辞書を使用します。
