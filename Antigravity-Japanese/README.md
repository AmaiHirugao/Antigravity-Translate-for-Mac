# Antigravity 日本語化ツールキット (macOS / Linux)

Google Antigravity デスクトップクライアント（macOS / Linux）の UI を日本語化し、日本語での開発インタラクションルールを提供するツールキットです。

---

## 主な機能

- **UI 日本語化パッチ**: メニュー、設定画面、エージェント管理、各種パネルを自然な日本語にローカライズします（コードエディタやターミナル出力は保護されます）。
- **日本語エージェントプラグイン (`Translator`)**: 日本語での応答・コメント規約や診断スキルを提供します。

---

## クイックスタート（macOS / Linux）

操作はすべて `commands/` フォルダ内のスクリプトから実行できます（実行前に Antigravity を完全に終了してください）。

### 1. 初回インストール
```bash
bash commands/install.sh
```

### 2. バージョンアップ（整合性問題対応）
macOS では日本語化パッチにより電子署名（ハッシュ値）が変更されるため、アプリ内の自動アップデートは利用できません。
代わりに以下のスクリプトを実行することで、**最新版への上書きインストールと日本語化パッチの再適用をまとめて完了**できます：

```bash
bash commands/update.sh
```
> ※ macOS の場合は Homebrew（`antigravity` Cask）を利用して自動で最新版に上書きしたあと、パッチを再適用します。

### 3. アンインストール（元の英語版へ復元）
```bash
bash commands/uninstall.sh
```

---

## CLI コマンド一覧

スクリプト内部では以下の `cli.js` コマンドを呼び出しています：

| コマンド | 説明 |
| :--- | :--- |
| `node cli.js install --with-plugin` | 日本語化パッチとプラグインを適用 |
| `node cli.js restore` | バックアップから元の英語版に復元 |
| `node cli.js status` | クライアントの稼働状況とパッチ適用状態を確認 |
| `node cli.js launch` | パッチ状態を確認してから Antigravity を起動 |

---

## 開発・テスト

```bash
# 依存関係のインストール
npm install

# 辞書ファイルの再ビルド（dict/src/ 編集後）
npm run build:dict

# 自動回帰テストの実行
npm test
```
