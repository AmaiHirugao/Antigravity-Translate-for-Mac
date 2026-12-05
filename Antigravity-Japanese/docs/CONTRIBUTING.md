# コントリビューションガイド (Contributing Guide)

**Antigravity 日本語化プロジェクト** へのご関心とご支援に感謝いたします！辞書の充実、注入パフォーマンスの最適化、macOS 向けツールの改善など、コミュニティからの貢献を歓迎します。

---

## 🌟 貢献原則と翻訳規範

パッチの専門性・一貫性・コード安全性を保つため、辞書エントリの修正や機能変更を行う際は以下の原則に従ってください。

### 1. 専門性と一貫性の原則（英語のまま保持する対象）
* **ブランド・製品名**: `Google`, `Gemini`, `Google AI Pro`, `Google AI Ultra`, `Antigravity`, `VS Code`, `Chrome`, `GitHub` などは英語のまま保持します。
* **技術略語・開発用語**: `API`, `MCP`, `CLI`, `IDE`, `Token / Tokens`, `JSON`, `YAML`, `URL`, `SSH`, `HTTP/HTTPS`, `SDK`, `IP`, `DNS`, `DOM`, `AST` などの一般的な技術略語は英語のまま保持します。
* **キー・ショートカット**: `Ctrl`, `Cmd`, `Shift`, `Alt`, `Enter`, `Esc`, `Tab`, `Space` などのキー名は英語のまま保持します。
* **モデル名**: `gemini-2.5-pro`, `claude-3-5-sonnet` などの公式モデル名は英語のまま保持します。
* **自然で明瞭な日本語 UI**: 設定説明、操作ボタン、ツールチップ、セクションタイトルなどは、正確で自然な日本語の技術用語に翻訳します。

### 2. コードとターミナルの絶対保護
* コア注入エンジンは、コードエディタ領域（`Monaco Editor` / `pre` / `code`）およびターミナル（`xterm`）の内容を絶対に誤翻訳・破壊してはなりません。

### 3. 画面位置とコンテンツ出所による翻訳制限
* ユーザーが作成したスキル、ルール、プラグイン、カスタムエージェントの名前・説明文・プロンプト・識別子は原文のまま保持し、翻訳しません。
* セクション見出し、操作ボタン、固定のステータスメッセージは日本語化します。
* `dict/src/ctx/` はソースファイルの分類用であり、ビルド時に統合されます。特定の箇所にのみ適用したいルールは、ランタイム側の境界条件で明示的に制限してください。
* 新しい辞書エントリを追加する際は、文脈・翻訳対象属性・動的挿入・非同期更新を確認し、曖昧な場合は原文を保持してください。

---

## 🛠️ ローカル開発とテスト手順

1. **リポジトリをフォーク＆クローン**:
   ```bash
   git clone https://github.com/<your-username>/antigravity-japanese.git
   cd antigravity-japanese
   ```

2. **依存関係のインストール**:
   ```bash
   npm install
   ```

3. **辞書またはコードの編集**:
   * 辞書: `dict/src/` 配下のソースファイルを編集し、`npm run build:dict` を実行して `dict/ja.json` と `dist/ja.bundle.json` を再ビルドしてください。
   * ランタイムエンジン: [`core/i18n-runtime.js`](core/i18n-runtime.js)
   * CLI ツール: [`cli.js`](cli.js)

4. **自動回帰テストの実行（すべて PASS すること）**:
   ```bash
   npm test
   ```

---

## 📝 Pull Request の手順

1. 機能ブランチを作成します:
   ```bash
   git checkout -b feat/add-new-translations
   ```
2. セマンティックコミット規約（`feat:`, `fix:`, `docs:` 等）に従ってコミットします:
   ```bash
   git commit -m "feat(dict): add translations for new workspace settings"
   ```
3. ブランチをプッシュし、`main` ブランチ宛てに Pull Request を作成してください。
