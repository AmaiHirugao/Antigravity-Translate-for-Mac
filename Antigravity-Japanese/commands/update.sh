#!/bin/bash
set -e

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
REPO_DIR="$( dirname "$DIR" )"

OS="$(uname -s)"

if [ "$OS" = "Darwin" ]; then
  echo "🔄 macOS: Homebrew 経由で Antigravity を最新版に更新します..."
  if brew list --cask antigravity >/dev/null 2>&1; then
    brew upgrade --cask antigravity
  else
    brew install --cask --force antigravity
  fi
  echo "🇯🇵 日本語化パッチを再適用します..."
  node "$REPO_DIR/cli.js" install --with-plugin
elif [ "$OS" = "Linux" ]; then
  echo "ℹ️ Linux ではパッケージマネージャー等で Antigravity 本体を更新したあと、日本語化パッチを再適用します。"
  node "$REPO_DIR/cli.js" install --with-plugin
else
  echo "❌ 未対応の OS です: $OS"
  exit 1
fi
