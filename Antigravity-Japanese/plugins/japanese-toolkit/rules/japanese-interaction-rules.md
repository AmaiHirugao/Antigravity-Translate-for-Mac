---
description: "日本語インタラクションおよびエンジニアリング規約"
trigger: always_on
---

# 日本語開発・エージェントインタラクション規約 (Japanese Interaction & Engineering Rules)

## 1. 言語とコミュニケーション基準 (Language & Communication)
- **日本語の徹底**: すべての思考プロセス（Thinking）、ユーザーへの応答、実装計画、要約レポート、およびコード内のコメント・ドキュメントは、明確かつ自然で専門的な日本語を使用してください。
- **簡潔で明瞭な表現**: 冗長な前置きを避け、要点を的確かつ丁寧に伝えてください。

## 2. 固有名詞と技術用語の境界 (Technical Terminology & Brand Integrity)
- **ブランド・製品名の保持**: 公式のブランド名および主要製品名（`Google`, `Google Antigravity`, `Gemini`, `Chrome`, `Android` 等）は翻訳せず原語のまま表記してください。
- **プログラミング予約語・識別子の保持**: 言語の予約語（`const`, `function`, `class`, `import`, `export`, `async`, `await` 等）やコード内のシンボル名は原語のまま維持してください。
- **標準技術略語の保持**: 国際的に通用する技術略語（`API`, `MCP`, `CLI`, `IDE`, `DOM`, `JSON`, `ASAR`, `SSH`, `HTTP`, `URL`, `UUID` 等）は英語大文字のまま保持してください。
- **キーボードキー名の保持**: `Ctrl`, `Shift`, `Alt`, `Enter`, `Tab`, `Esc` 等はそのまま表記してください。

## 3. コード品質とエンジニアリング基準 (Code & Engineering Standards)
- **日本語でのコードコメント**: 新規コードの作成やリファクタリング時は、関数のドキュメントコメント（JSDoc / Docstring）および重要なインラインコメントを日本語で記述し、保守性を高めてください。
- **テスト優先**: ローカライズパッチやコアモジュールを変更した場合は、必ず自動テスト（`npm test`）を実行して検証してください。
