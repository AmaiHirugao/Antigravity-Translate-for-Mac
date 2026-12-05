#!/bin/bash
# Antigravity の終了を監視し、パッチ解除 → アップデート待機 → パッチ再適用を自動で行うスクリプト

REPO_DIR="/Users/owner/antigravity-japanese"
NODE_BIN="$(which node || echo '/opt/homebrew/bin/node')"
WAS_RUNNING=0

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1"
}

log "Antigravity 日本語化自動パッチ監視を開始しました。"

while true; do
  if pgrep -x "Antigravity" > /dev/null 2>&1; then
    if [ "$WAS_RUNNING" -eq 0 ]; then
      log "Antigravity の起動を検知しました。"
      WAS_RUNNING=1
    fi
  else
    if [ "$WAS_RUNNING" -eq 1 ]; then
      log "Antigravity の終了を検知しました。日本語化パッチを解除します..."
      "$NODE_BIN" "$REPO_DIR/cli.js" restore

      # アップデーター（ShipIt 等）の起動・処理を待機
      log "アップデート処理の確認・待機中（10秒）..."
      sleep 10

      WAIT_COUNT=0
      while pgrep -f "ShipIt" > /dev/null 2>&1 && [ "$WAIT_COUNT" -lt 60 ]; do
        log "アップデート処理（ShipIt）が進行中です。完了を待機しています..."
        sleep 2
        WAIT_COUNT=$((WAIT_COUNT + 1))
      done

      log "日本語化パッチを再適用します..."
      "$NODE_BIN" "$REPO_DIR/cli.js" install --with-plugin --force
      log "日本語化パッチの再適用が完了しました。"

      WAS_RUNNING=0
    fi
  fi
  sleep 3
done
