#!/usr/bin/env node

/**
 * Antigravity Japanese Localization CLI
 * Cross-platform patcher and lifecycle manager (Windows / macOS / Linux)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execSync } = require('child_process');
const { getUnpackArgs, verifyUnpackedOutput } = require('./core/asar-unpack');

const PROJECT_ROOT = __dirname;
const DICT_PATH = path.join(PROJECT_ROOT, 'dict', 'ja.json');
const RUNTIME_PATH = path.join(PROJECT_ROOT, 'core', 'i18n-runtime.js');
const findVsCodeExtensionDir = () => null;
const isVsCodeExtensionPatched = () => false;
const installVsCodePatch = () => {};
const restoreVsCodePatch = () => {};

// Platform paths
function getCandidateAsarPaths(platform = os.platform(), homedir = os.homedir()) {

  if (platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(homedir, 'AppData', 'Local');
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    return [
      path.join(localAppData, 'Programs', 'antigravity', 'resources', 'app.asar'),
      path.join(programFiles, 'antigravity', 'resources', 'app.asar'),
      path.join(programFiles, 'Google Antigravity', 'resources', 'app.asar'),
      path.join(homedir, 'AppData', 'Roaming', 'antigravity', 'resources', 'app.asar'),
    ];
  } else if (platform === 'darwin') {
    return [
      '/Applications/Antigravity.app/Contents/Resources/app.asar',
      path.join(homedir, 'Applications', 'Antigravity.app', 'Contents', 'Resources', 'app.asar'),
    ];
  } else {
    // Linux
    return [
      '/opt/antigravity/resources/app.asar',
      '/usr/lib/antigravity/resources/app.asar',
      '/usr/share/antigravity/resources/app.asar',
      path.join(homedir, '.local', 'share', 'antigravity', 'resources', 'app.asar'),
    ];
  }
}

// 冷启动断电与异常中断自愈守卫 (Cold-Boot Crash-Resilient Auto-Healing)
function tryRecoverSwappedAsar(targetAsarPath) {
  if (!targetAsarPath) return false;
  const swapOldPath = path.join(path.dirname(targetAsarPath), 'app.asar.swap-old');
  if (!fs.existsSync(targetAsarPath) && fs.existsSync(swapOldPath)) {
    try {
      fs.renameSync(swapOldPath, targetAsarPath);
      console.log(`🛡️ [起動時自動復旧] 異常終了時に残された一時ファイル ${swapOldPath} を検出し、${targetAsarPath} へ安全に復元しました。`);
      return true;
    } catch (e) {
      try {
        fs.copyFileSync(swapOldPath, targetAsarPath);
        fs.rmSync(swapOldPath, { force: true });
        console.log(`🛡️ [起動時自動復旧] コピーフォールバックにより ${targetAsarPath} を復元しました。`);
        return true;
      } catch (copyErr) {}
    }
  }
  return false;
}

function findAsarPath(customPath) {
  if (customPath) {
    const resolved = path.resolve(customPath);
    const isDirectory = fs.existsSync(resolved) && fs.statSync(resolved).isDirectory();
    const candidates = isDirectory ? [
      path.join(resolved, 'resources', 'app.asar'),
      path.join(resolved, 'app.asar'),
      path.join(resolved, 'Contents', 'Resources', 'app.asar')
    ] : [resolved];
    for (const candidate of candidates) {
      tryRecoverSwappedAsar(candidate);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    }

    console.error(`❌ 指定されたパスに app.asar が見つかりません: ${customPath}`);
    process.exit(1);
  }

  const candidates = getCandidateAsarPaths();
  for (const p of candidates) {
    tryRecoverSwappedAsar(p);
    if (fs.existsSync(p)) {
      return p;
    }
  }
  return null;
}

function isProcessRunning() {
  const platform = os.platform();
  try {
    if (platform === 'win32') {
      const stdout = execSync('tasklist /FI "IMAGENAME eq Antigravity.exe" /NH', { encoding: 'utf-8' });
      return stdout.toLowerCase().includes('antigravity.exe');
    } else {
      const stdout = execSync('pgrep -i antigravity || true', { encoding: 'utf-8' });
      return stdout.trim().length > 0;
    }
  } catch (e) {
    return false;
  }
}

function isProtectedEnvironment() {
  return Boolean(
    process.env.ANTIGRAVITY_AGENT ||
    process.env.ANTIGRAVITY_CONVERSATION_ID ||
    process.env.ANTIGRAVITY_AGENTAPI_EXE ||
    process.env.AGY_NO_KILL === '1' ||
    process.env.NODE_ENV === 'test'
  );
}

function confirmCloseClient(appName = 'Antigravity') {
  if (isProtectedEnvironment()) {
    console.warn(`\n🛡️ [安全保護] 現在 ${appName} エージェントセッションまたは保護環境内で実行中のため、ホストクライアントの強制終了は禁止されています。`);
    return false;
  }

  const args = process.argv.slice(2);
  if (args.includes('--force') || args.includes('-f') || args.includes('-y') || args.includes('--yes')) {
    return true;
  }

  if (!process.stdin.isTTY) {
    console.error(`\n⚠️ ${appName} クライアントが現在実行中です！`);
    console.error(`未保存の作業を保護するため、インストーラーを一時停止しました。クライアントを手動で終了するか、--force オプションを付けて実行してください。`);
    return false;
  }

  console.log(`\n⚠️ ${appName} クライアントが現在実行中です！`);
  console.log(`ファイルの書き込み競合を防ぎ、進行中の会話や未保存の作業を保護するため、クライアントを終了して続行しますか？`);
  process.stdout.write(`👉 [y/N] を入力して終了を確認（デフォルト N でキャンセル）: `);

  try {
    const buffer = Buffer.alloc(1024);
    const bytesRead = fs.readSync(0, buffer, 0, 1024, null);
    const answer = buffer.toString('utf8', 0, bytesRead).trim().toLowerCase();
    if (answer === 'y' || answer === 'yes') {
      return true;
    }
  } catch (e) {}

  return false;
}

function closeAntigravitySafely() {
  // 安全铁律：严禁在 Antigravity 智能体会话内部或显式保护模式下强杀自身宿主进程！
  if (isProtectedEnvironment()) {
    console.warn('🛡️ [安全保護] Antigravity エージェントセッションまたは保護環境内で実行中のため、ホストプロセスの強制終了をブロックしました。');
    return false;
  }

  try {
    if (os.platform() === 'win32') {
      execSync('taskkill /F /IM Antigravity.exe', { stdio: 'ignore' });
    } else {
      execSync('pkill -i antigravity || true', { stdio: 'ignore' });
    }
    return true;
  } catch (e) {
    return false;
  }
}

// 计算 ASAR 内容指纹，用于版本化纯净备份（官方升级后指纹变化即重建基线）
function getAsarFingerprint(asarPath) {
  try {
    if (!asarPath || !fs.existsSync(asarPath)) return null;
    const buf = fs.readFileSync(asarPath);
    return crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
  } catch (e) {
    return null;
  }
}

function ensureAsarTool() {
  try {
    execSync('npx --version', { stdio: 'ignore' });
    return true;
  } catch (e) {
    console.error('❌ システムに Node.js および npx がインストールされている必要があります。');
    process.exit(1);
  }
}

function getBundleScript() {
  const dictContent = fs.readFileSync(DICT_PATH, 'utf-8');
  const runtimeContent = fs.readFileSync(RUNTIME_PATH, 'utf-8');

  return `
// --- Antigravity Japanese Localization Injection Start ---
(function() {
  try {
    window.__AGY_I18N_DATA__ = ${dictContent.trim()};
    ${runtimeContent}
  } catch(e) {
    console.error('[AGY-i18n] Runtime Injection Error:', e);
  }
})();
// --- Antigravity Japanese Localization Injection End ---
`;
}

function patchMenuFile(menuFilePath) {
  if (!fs.existsSync(menuFilePath)) return;
  let content = fs.readFileSync(menuFilePath, 'utf-8');
  
  const replacements = [
    { from: "'New Window'", to: "'新しいウィンドウ'" },
    { from: '"New Window"', to: '"新しいウィンドウ"' },
    { from: "'Docs'", to: "'ドキュメント'" },
    { from: '"Docs"', to: '"ドキュメント"' },
    { from: "'Command Palette'", to: "'コマンドパレット'" },
    { from: '"Command Palette"', to: '"コマンドパレット"' },
    { from: "'Maximize'", to: "'最大化'" },
    { from: '"Maximize"', to: '"最大化"' },
    { from: "'Minimize'", to: "'最小化'" },
    { from: '"Minimize"', to: '"最小化"' },
    { from: "'Close Window'", to: "'ウィンドウを閉じる'" },
    { from: '"Close Window"', to: '"ウィンドウを閉じる"' },
    { from: "'Toggle Full Screen'", to: "'フルスクリーン切り替え'" },
    { from: '"Toggle Full Screen"', to: '"フルスクリーン切り替え"' },
    { from: "'Zoom In'", to: "'拡大'" },
    { from: '"Zoom In"', to: '"拡大"' },
    { from: "'Zoom Out'", to: "'縮小'" },
    { from: '"Zoom Out"', to: '"縮小"' },
    { from: "'Reset Zoom'", to: "'ズームをリセット'" },
    { from: '"Reset Zoom"', to: '"ズームをリセット"' },
    { from: "'Toggle Developer Tools'", to: "'開発者ツールを切り替える'" },
    { from: '"Toggle Developer Tools"', to: '"開発者ツールを切り替える"' },
    { from: 'updater_1.MenuUpdateStep.CheckForUpdates', to: '"アップデートを確認"' },
    { from: "'Connect to WSL'", to: "'WSL に接続'" },
    { from: '"Connect to WSL"', to: '"WSL に接続"' },
    { from: "'Reopen Locally'", to: "'ローカルで再度開く'" },
    { from: '"Reopen Locally"', to: '"ローカルで再度開く"' },
  ];

  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }

  fs.writeFileSync(menuFilePath, content, 'utf-8');
}

function patchIpcHandlersFile(ipcFilePath) {
  if (!fs.existsSync(ipcFilePath)) return;
  let content = fs.readFileSync(ipcFilePath, 'utf-8');
  const replacements = [
    { from: "'Open workspace'", to: "'ワークスペースを開く'" },
    { from: '"Open workspace"', to: '"ワークスペースを開く"' },
    { from: "'Open workspaces'", to: "'複数のワークスペースを開く'" },
    { from: '"Open workspaces"', to: '"複数のワークスペースを開く"' },
    { from: "'Folder is on the Windows filesystem'", to: "'フォルダは Windows ファイルシステム上にあります'" },
    { from: '"Folder is on the Windows filesystem"', to: '"フォルダは Windows ファイルシステム上にあります"' }
  ];
  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }

  // ネイティブ右クリックコンテキストメニュー多言語化フック
  const contextMenuHeader = 'function buildContextMenuTemplate(items, onSelect) {';
  if (content.includes(contextMenuHeader)) {
    const baseMenuMap = {
      // 基本編集操作
      'Cut': '切り取り',
      'Copy': 'コピー',
      'Paste': '貼り付け',
      'Select All': 'すべて選択',
      'Undo': '元に戻す',
      'Redo': 'やり直し',

      // 会話とプロジェクトコンテキスト
      'Rename': '名前の変更',
      'Mark Unread': '未読にする',
      'Mark Read': '既読にする',
      'Split': '分割',
      'Fork': 'フォーク',
      'Archive': 'アーカイブ',
      'Delete': '削除',
      'View Debug': 'デバッグ情報を表示',
      'Share': '共有',
      'Pin': 'ピン留め',
      'Unpin': 'ピン留めを外す',
      'Duplicate': '複製',

      // コピーサブメニュー (Copy Submenu)
      'Conversation Name': '会話名',
      'Conversation ID': '会話 ID',
      'Project Name': 'プロジェクト名',
      'Project ID': 'プロジェクト ID',
      'File Path': 'ファイルパス',
      'Relative Path': '相対パス',
      'Branch Name': 'ブランチ名',
      'Commit Hash': 'コミットハッシュ',
      'Copy Path': 'パスをコピー',
      'Copy Relative Path': '相対パスをコピー',
      'Copy Link': 'リンクをコピー',
      'Copy Markdown': 'Markdown をコピー',
      'Copy Content': '内容をコピー',

      // 分割サブメニュー (Split Submenu)
      'Split Right': '右に分割',
      'Split Down': '下に分割',
      'Split Up': '上に分割',
      'Split Left': '左に分割',
      'Replace With New': '新規会話で置き換える',
      'Replace with New': '新規会話で置き換える',
      'Replace with new': '新規会話で置き換える',
      'Move to Group': 'グループに移動',
      'Move to group': 'グループに移動',

      // タブとウィンドウ管理
      'Close': '閉じる',
      'Close Others': '他のタブを閉じる',
      'Close to the Right': '右側をすべて閉じる',
      'Close Saved': '保存済みタブを閉じる',
      'Close All': 'すべて閉じる',
      'Open in New Window': '新しいウィンドウで開く',
      'Open in Browser': 'ブラウザで開く',
      'Show in File Explorer': 'エクスプローラーで表示',
      'Show in Explorer': 'エクスプローラーで表示',
      'Reveal in File Explorer': 'エクスプローラーで表示',
      'Open in File Explorer': 'エクスプローラーで開く',
      'Show in Finder': 'Finder で表示',
      'Reveal in Finder': 'Finder で表示',
      'Show in File Manager': 'ファイルマネージャーで表示'
    };

    // 尝试融合编译好的 zh-CN 字典短词条
    const mergedMap = {};
    if (fs.existsSync(DICT_PATH)) {
      try {
        const d = JSON.parse(fs.readFileSync(DICT_PATH, 'utf-8'));
        if (d && d.exact) {
          for (const [k, v] of Object.entries(d.exact)) {
            if (k.length > 0 && k.length <= 40 && typeof v === 'string') {
              mergedMap[k] = v;
            }
          }
        }
      } catch (_) {}
    }
    Object.assign(mergedMap, baseMenuMap);

    const injection = `
const __AGY_CONTEXT_MENU_MAP__ = ${JSON.stringify(mergedMap)};
function __agyTranslateContextLabel__(lbl) {
  if (!lbl || typeof lbl !== 'string') return lbl;
  return __AGY_CONTEXT_MENU_MAP__[lbl] || lbl;
}
`;
    // 若已注入过旧版本，先剥离
    const existingInjectionRegex = /\n?const __AGY_CONTEXT_MENU_MAP__ = [\s\S]*?function __agyTranslateContextLabel__[\s\S]*?\n}\n/g;
    if (existingInjectionRegex.test(content)) {
      content = content.replace(existingInjectionRegex, '');
    }
    content = injection + content;
    content = content.split("label: item.label ?? ''").join("label: __agyTranslateContextLabel__(item.label ?? '')");
  }

  fs.writeFileSync(ipcFilePath, content, 'utf-8');
}

function patchIdeWizardFile(wizardFilePath) {
  if (!fs.existsSync(wizardFilePath)) return;
  let content = fs.readFileSync(wizardFilePath, 'utf-8');
  const replacements = [
    { from: 'Welcome to Antigravity', to: 'Antigravity へようこそ' },
    { from: 'Setting up…', to: 'セットアップ中…' },
    { from: 'Welcome to the new Antigravity!', to: '新しい Antigravity へようこそ！' },
    { from: "Antigravity has been redesigned to put agents first with new capabilities. If you'd still like a code editor, you can download it as a separate app named <b>Antigravity IDE</b>.", to: 'Antigravity は新しい機能を備えたエージェントファーストな体験へと刷新されました。コードエディタを引き続きご利用になりたい場合は、別アプリ <b>Antigravity IDE</b> としてダウンロードできます。' },
    { from: 'Download the Antigravity IDE', to: 'Antigravity IDE をダウンロード' },
    { from: 'Explore the new Antigravity', to: '新しい Antigravity を探索' }
  ];
  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }
  fs.writeFileSync(wizardFilePath, content, 'utf-8');
}

function patchUpdaterFile(updaterFilePath) {
  if (!fs.existsSync(updaterFilePath)) return;
  let content = fs.readFileSync(updaterFilePath, 'utf-8');
  const replacements = [
    { from: "title: 'Check for Updates'", to: "title: 'アップデートの確認'" },
    { from: 'title: "Check for Updates"', to: 'title: "アップデートの確認"' },
    { from: "message: 'No updates available'", to: "message: '利用可能なアップデートはありません'" },
    { from: 'message: "No updates available"', to: 'message: "利用可能なアップデートはありません"' },
    { from: "buttons: ['OK']", to: "buttons: ['OK']" },
    { from: 'buttons: ["OK"]', to: 'buttons: ["OK"]' },
    { from: 'MenuUpdateStep["CheckForUpdates"] = "Check for Updates"', to: 'MenuUpdateStep["CheckForUpdates"] = "アップデートを確認"' },
    { from: 'MenuUpdateStep["CheckingForUpdates"] = "Checking for Updates..."', to: 'MenuUpdateStep["CheckingForUpdates"] = "アップデートを確認中..."' },
    { from: 'MenuUpdateStep["DownloadingUpdate"] = "Downloading Update..."', to: 'MenuUpdateStep["DownloadingUpdate"] = "アップデートをダウンロード中..."' },
    { from: 'MenuUpdateStep["RestartToUpdate"] = "Restart to Update"', to: 'MenuUpdateStep["RestartToUpdate"] = "再起動してアップデート"' }
  ];
  for (const r of replacements) {
    content = content.split(r.from).join(r.to);
  }
  fs.writeFileSync(updaterFilePath, content, 'utf-8');
}

function patchMainFile(mainFilePath) {
  if (!fs.existsSync(mainFilePath)) return;
  let content = fs.readFileSync(mainFilePath, 'utf-8');

  // 1. システムトレイ初期テキストとコンテキストメニュー
  content = content.replace(/label:\s*['"]No agents running['"]/g, "label: '実行中のエージェントはありません'");
  content = content.replace(/label:\s*`Open \$\{([^\}]+)\}`/g, "label: `${$1} を開く`");
  content = content.replace(/label:\s*['"]Open ['"]\s*\+\s*([a-zA-Z0-9_\.]+\.getName\(\))/g, "label: $1 + ' を開く'");
  content = content.replace(/label:\s*['"]Quit['"]/g, "label: '終了'");

  // 2. 終了確認ダイアログ・エラー・起動エラー
  content = content.replace(/title:\s*['"]Confirm Quit['"]/g, "title: '終了の確認'");
  content = content.replace(/message:\s*['"]Are you sure you want to quit\?['"]/g, "message: '本当に終了しますか？'");
  content = content.replace(/detail:\s*['"]There may be agents or background tasks running\.['"]/g, "detail: '実行中のエージェントまたはバックグラウンドタスクがある可能性があります。'");
  content = content.replace(/buttons:\s*\[\s*['"]Cancel['"]\s*,\s*['"]Quit['"]\s*\]/g, "buttons: ['キャンセル', '終了']");
  content = content.replace(/['"]Binary not found['"]/g, "'バイナリが見つかりません'");
  content = content.replace(/['"]Startup failed['"]/g, "'起動に失敗しました'");

  // 3. macOS Dock メニュー
  content = content.replace(/label:\s*['"]New Window['"]/g, "label: '新しいウィンドウ'");

  // 4. WSL 通知
  content = content.replace(/title:\s*['"]WSL distro not found['"]/g, "title: 'WSL ディストリビューションが見つかりません'");
  content = content.replace(/['"]WSL distro not found['"]/g, "'WSL ディストリビューションが見つかりません'");
  content = content.replace(/['"]Antigravity opened on Windows instead\.['"]/g, "'Antigravity は代わりに Windows 側で開かれました。'");

  fs.writeFileSync(mainFilePath, content, 'utf-8');
}

function patchWslFile(wslFilePath) {
  if (!fs.existsSync(wslFilePath)) return;
  let content = fs.readFileSync(wslFilePath, 'utf-8');
  content = content.replace(/This folder is on the Windows filesystem\. Accessing it from WSL \(via \/mnt\) can be slow — for best performance keep projects inside the WSL filesystem\./g, 'このフォルダは Windows ファイルシステム上にあります。WSL から (/mnt 経由で) アクセスすると低速になる場合があります。最高のパフォーマンスを得るにはプロジェクトを WSL ファイルシステム内に配置してください。');
  content = content.replace(/This location cannot be opened in WSL:/g, 'この場所は WSL で開けません:');
  content = content.replace(/Downloading the Antigravity binary(?:\u2026|\\u2026|\.{3})/g, 'Antigravity バイナリをダウンロード中…');
  content = content.replace(/Installing into \$\{distro\}(?:\u2026|\\u2026|\.{3})/g, '${distro} にインストール中…');
  fs.writeFileSync(wslFilePath, content, 'utf-8');
}

function patchProvisionSplashFile(splashFilePath) {
  if (!fs.existsSync(splashFilePath)) return;
  let content = fs.readFileSync(splashFilePath, 'utf-8');
  content = content.replace(/Setting up WSL:\s*\$\{escapeHtml\(distro\)\}/g, 'WSL 環境をセットアップ中: ${escapeHtml(distro)}');
  fs.writeFileSync(splashFilePath, content, 'utf-8');
}

function patchTrayFile(trayFilePath) {
  if (!fs.existsSync(trayFilePath)) return;
  let content = fs.readFileSync(trayFilePath, 'utf-8');

  const dynamicRegex = /\(count\s*>\s*0\s*\?\s*`\$\{count\}`\s*:\s*['"]No['"]\)\s*\+\s*['"] agent['"]\s*\+\s*\(count\s*===\s*1\s*\?\s*['"]['"]\s*:\s*['"]s['"]\)\s*\+\s*['"] running['"]/g;
  if (dynamicRegex.test(content)) {
    content = content.replace(dynamicRegex, "(count > 0 ? `${count} 個のエージェントが実行中` : '実行中のエージェントはありません')");
  } else {
    content = content.split("' agent' + (count === 1 ? '' : 's') + ' running'").join("' 個のエージェントが実行中'");
    content = content.split('" agent" + (count === 1 ? "" : "s") + " running"').join('" 個のエージェントが実行中"');
    content = content.split("'No agents running'").join("'実行中のエージェントはありません'");
    content = content.split('"No agents running"').join('"実行中のエージェントはありません"');
  }

  fs.writeFileSync(trayFilePath, content, 'utf-8');
}

const MIN_NODE_VERSION = 18;

function runPreflightCheck(customPath) {
  const checks = [];
  let allPassed = true;

  // 1. Node.js 运行时最低版本检测 (支持所有更高版本，绝不限制上限)
  const nodeVerStr = process.version.replace(/^v/, '');
  const majorVer = parseInt(nodeVerStr.split('.')[0], 10);
  const nodePassed = !isNaN(majorVer) && majorVer >= MIN_NODE_VERSION;
  checks.push({
    name: 'Node.js ランタイムバージョン',
    detail: `現在: v${nodeVerStr} (要件: >= v${MIN_NODE_VERSION}.0.0)`,
    passed: nodePassed,
    critical: true
  });
  if (!nodePassed) allPassed = false;

  // 2. npx / npm ツールの利用可否チェック
  let npxPassed = false;
  try {
    execSync('npx --version', { stdio: 'ignore' });
    npxPassed = true;
  } catch (e) {}
  checks.push({
    name: 'NPX リソース展開ツール',
    detail: npxPassed ? '準備完了' : 'npx ツールが検出されませんでした (Node.js 環境をインストールしてください)',
    passed: npxPassed,
    critical: true
  });
  if (!npxPassed) allPassed = false;

  // 3. クライアントインストールと asar パス検出
  const asarPath = findAsarPath(customPath);
  const installPassed = !!asarPath;
  checks.push({
    name: 'Antigravity クライアント検出状態',
    detail: installPassed ? `検出済み (${asarPath})` : 'クライアントのインストールパスを自動検出できませんでした',
    passed: installPassed,
    critical: true
  });
  if (!installPassed) allPassed = false;

  // 4. プロセス占有とファイルロック状態
  const running = isProcessRunning();
  checks.push({
    name: 'プロセス稼働・ファイルロック状態',
    detail: running ? '実行中 (インストーラーが安全にファイルロックを解放します)' : '準備完了 (未実行、ロックなし)',
    passed: true,
    critical: false
  });

  return {
    allPassed,
    asarPath,
    checks
  };
}

function install(customPath) {
  console.log('🔍 [1/5] 事前環境ヘルスチェック (Pre-flight Checks) を実行しています...');
  const preflight = runPreflightCheck(customPath);
  for (const c of preflight.checks) {
    const icon = c.passed ? '✅' : (c.critical ? '❌' : '⚠️');
    console.log(`   ${icon} ${c.name}: ${c.detail}`);
  }

  if (!preflight.allPassed) {
    console.error('\n❌ 前提条件チェックに失敗したため、インストールを中止しました。上記のメッセージを確認してください。');
    process.exit(1);
  }

  const asarPath = preflight.asarPath;

  if (!customPath && isProcessRunning()) {
    if (isProtectedEnvironment()) {
      console.log('\n🛡️ [セッション無停止事前注入モード] Antigravity セッション内部で実行中のため、ホストを強制終了せず日本語化パッケージを事前構築して終了時自動適用を待機します...');
    } else {
      const shouldClose = confirmCloseClient('Antigravity');
      if (!shouldClose) {
        console.log('\nℹ️ インストールをキャンセルしました。作業を保存し Antigravity クライアントを終了してから再実行してください。');
        process.exit(0);
      }
      console.log('\n🔄 ファイルロック解放のためクライアントを安全に終了しています...');
      closeAntigravitySafely();
    }
  }

  const resourcesDir = path.dirname(asarPath);
  const backupPath = path.join(resourcesDir, 'app.asar.bak');
  const backupFpPath = path.join(resourcesDir, 'app.asar.bak.fingerprint');
  const tempExtractDir = path.join(resourcesDir, '__asar_temp_unpack__');

  console.log('📦 [2/5] 安全バックアップを確認しています...');
  const isPatched = isAsarPatched(asarPath);
  const currentFp = getAsarFingerprint(asarPath);
  let prevFp = null;
  if (fs.existsSync(backupFpPath)) {
    try { prevFp = fs.readFileSync(backupFpPath, 'utf8').trim(); } catch (e) {}
  }

  if (!isPatched) {
    if (!fs.existsSync(backupPath) || currentFp !== prevFp) {
      if (fs.existsSync(backupPath)) fs.rmSync(backupPath, { force: true });
      fs.copyFileSync(asarPath, backupPath);
      fs.writeFileSync(backupFpPath, String(currentFp), 'utf8');
      console.log(`✅ 現在の公式オリジナル版のバックアップを作成しました: ${backupPath} (fingerprint ${currentFp})`);
    } else {
      console.log(`ℹ️ 公式ベースラインバックアップは最新です (fingerprint ${currentFp})。スキップします。`);
    }
  } else {
    if (fs.existsSync(backupPath)) {
      console.log(`ℹ️ すでにパッチ適用済みのため、既存のオリジナルバックアップ (${backupPath}) を保護・維持します`);
    } else {
      console.log(`⚠️ 警告: 現在の ASAR はすでにパッチ済みで過去のオリジナルバックアップがありません。二重汚染を防ぐためバックアップ上書きをスキップします`);
    }
  }

  // 2. Extract
  console.log('⚙️ [3/5] リソースパッケージ (ASAR) を展開しています...');
  if (fs.existsSync(tempExtractDir)) {
    fs.rmSync(tempExtractDir, { recursive: true, force: true });
  }

  try {
    const asarBin = path.join(__dirname, 'node_modules', '.bin', os.platform() === 'win32' ? 'asar.cmd' : 'asar');
    const extractCmd = fs.existsSync(asarBin)
      ? `"${asarBin}" extract "${asarPath}" "${tempExtractDir}"`
      : `npx -y @electron/asar@3.2.14 extract "${asarPath}" "${tempExtractDir}"`;
    execSync(extractCmd, { stdio: 'inherit' });
  } catch (err) {
    console.error('❌ app.asar の展開に失敗しました:', err.message);
    process.exit(1);
  }

  // 3. Patch Preload & Menu
  console.log('💉 [4/5] 日本語化エンジンと辞書を注入しています...');
  const preloadPath = path.join(tempExtractDir, 'dist', 'preload.js');
  const menuPath = path.join(tempExtractDir, 'dist', 'menu.js');

  if (!fs.existsSync(preloadPath)) {
    console.error(`❌ preload スクリプトが見つかりません: ${preloadPath}`);
    process.exit(1);
  }

  const bundleScript = getBundleScript();
  let preloadContent = fs.readFileSync(preloadPath, 'utf-8');

  // Check if already patched
  if (preloadContent.includes('Antigravity Japanese Localization Injection')) {
    const regex = /(?:\r?\n){0,2}\/\/ --- Antigravity Japanese Localization Injection Start ---[\s\S]*?\/\/ --- Antigravity Japanese Localization Injection End ---(?:\r?\n)?/g;
    preloadContent = preloadContent.replace(regex, '');
  }
  if (preloadContent.includes('Antigravity Chinese Localization Injection')) {
    const regex = /(?:\r?\n){0,2}\/\/ --- Antigravity Chinese Localization Injection Start ---[\s\S]*?\/\/ --- Antigravity Chinese Localization Injection End ---(?:\r?\n)?/g;
    preloadContent = preloadContent.replace(regex, '');
  }

  preloadContent += '\n' + bundleScript;
  fs.writeFileSync(preloadPath, preloadContent, 'utf-8');

  if (fs.existsSync(menuPath)) {
    patchMenuFile(menuPath);
  }

  const ipcPath = path.join(tempExtractDir, 'dist', 'ipcHandlers.js');
  if (fs.existsSync(ipcPath)) {
    patchIpcHandlersFile(ipcPath);
  }

  const wizardHtmlPath = path.join(tempExtractDir, 'dist', 'ideInstall', 'wizardHtml.js');
  if (fs.existsSync(wizardHtmlPath)) {
    patchIdeWizardFile(wizardHtmlPath);
  }

  const updaterPath = path.join(tempExtractDir, 'dist', 'updater.js');
  if (fs.existsSync(updaterPath)) {
    patchUpdaterFile(updaterPath);
  }

  const mainPath = path.join(tempExtractDir, 'dist', 'main.js');
  if (fs.existsSync(mainPath)) {
    patchMainFile(mainPath);
  }

  const trayPath = path.join(tempExtractDir, 'dist', 'tray.js');
  if (fs.existsSync(trayPath)) {
    patchTrayFile(trayPath);
  }

  const wslPath = path.join(tempExtractDir, 'dist', 'wsl.js');
  if (fs.existsSync(wslPath)) {
    patchWslFile(wslPath);
  }

  const splashPath = path.join(tempExtractDir, 'dist', 'provisionSplash.js');
  if (fs.existsSync(splashPath)) {
    patchProvisionSplashFile(splashPath);
  }

  // 4. Pack back
  console.log('🔄 [5/5] リソースを再パッケージしてパッチを適用しています...');
  const tempNewAsar = path.join(resourcesDir, 'app.asar.new');
  if (fs.existsSync(tempNewAsar)) fs.rmSync(tempNewAsar, { force: true });
  const tempUnpackedDir = tempNewAsar + '.unpacked';
  if (fs.existsSync(tempUnpackedDir)) {
    console.error('❌ 前回の再パッケージで残された展開ディレクトリが見つかりました。確認して削除してください: ' + tempUnpackedDir);
    process.exit(1);
  }

  try {
    const unpackArgs = getUnpackArgs(asarPath).map(arg => `"${arg}"`).join(' ');
    const asarBin = path.join(__dirname, 'node_modules', '.bin', os.platform() === 'win32' ? 'asar.cmd' : 'asar');
    const packCmd = fs.existsSync(asarBin)
      ? `"${asarBin}" pack "${tempExtractDir}" "${tempNewAsar}" ${unpackArgs}`
      : `npx -y @electron/asar@3.2.14 pack "${tempExtractDir}" "${tempNewAsar}" ${unpackArgs}`;
    execSync(packCmd, { stdio: 'inherit' });
    const externalCount = verifyUnpackedOutput(asarPath, tempNewAsar);
    if (externalCount) console.log(`✅ 外部展開ファイル ${externalCount} 件の整合性を検証しました`);
    if (fs.existsSync(tempUnpackedDir)) fs.rmSync(tempUnpackedDir, { recursive: true, force: true });
    
    // 带自动回滚的双阶段安全替换架构 (Two-Phase Staged Swap with Automatic Rollback)
    const swapOldAsar = path.join(resourcesDir, 'app.asar.swap-old');
    if (fs.existsSync(swapOldAsar)) fs.rmSync(swapOldAsar, { force: true });

    let replaceSuccess = false;
    let isSwapped = false;
    let lastError = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        // 阶段 1: 将原 app.asar rename 为 app.asar.swap-old（安全暂存原版，绝不直接物理删除！）
        if (!isSwapped && fs.existsSync(asarPath)) {
          fs.renameSync(asarPath, swapOldAsar);
          isSwapped = true;
        }
        // 阶段 2: 将生成好的 app.asar.new rename 为 app.asar
        fs.renameSync(tempNewAsar, asarPath);
        replaceSuccess = true;
        break;
      } catch (permErr) {
        lastError = permErr;
        if (permErr.code === 'EPERM' || permErr.code === 'EBUSY') {
          if (attempt < 4) {
            try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400); } catch (_) {}
          }
        } else {
          break;
        }
      }
    }

    if (!replaceSuccess) {
      if (isSwapped && fs.existsSync(swapOldAsar)) {
        try {
          if (fs.existsSync(asarPath)) fs.rmSync(asarPath, { force: true });
          fs.renameSync(swapOldAsar, asarPath);
          console.log('✅ ホストクライアントをインストール前の完全な状態にロールバックしました。ファイル損失はありません。');
        } catch (rollbackErr) {
          console.error('❌ ロールバック中にエラーが発生しました:', rollbackErr.message);
        }
      }

      const isLockedErr = lastError && (lastError.code === 'EBUSY' || lastError.code === 'EPERM');
      if (!customPath && isProtectedEnvironment() && isLockedErr && fs.existsSync(tempNewAsar)) {
        const stagedAsar = path.join(resourcesDir, 'app.asar.staged');
        if (fs.existsSync(stagedAsar)) fs.rmSync(stagedAsar, { force: true });
        fs.renameSync(tempNewAsar, stagedAsar);
        if (fs.existsSync(tempExtractDir)) fs.rmSync(tempExtractDir, { recursive: true, force: true });

        try {
          const { spawn } = require('child_process');
          const child = spawn(process.execPath, [__filename, 'apply-staged', '--path', asarPath], {
            detached: true,
            stdio: 'ignore',
            windowsHide: true
          });
          child.unref();
        } catch (_) {}

        console.log('\n✨ ==============================================');
        console.log('✨ [無停止事前注入準備完了] 最新の日本語化パッケージを事前構築しました: app.asar.staged');
        console.log('✨ バックグラウンド待機プロセスを開始しました。後ほど Antigravity クライアントを正常終了すると、');
        console.log('✨ 0.5秒以内に自動で置き換わり、次回起動時から日本語UIが有効になります！');
        console.log('✨ ==============================================\n');
        return;
      }

      console.error('\n⚠️ [自動ロールバック発動] ASAR の置き換えに失敗したため、元のファイルへ復元しています...');
      if (fs.existsSync(tempNewAsar)) fs.rmSync(tempNewAsar, { force: true });
      if (fs.existsSync(tempExtractDir)) fs.rmSync(tempExtractDir, { recursive: true, force: true });
      console.error('\n❌ ファイルが使用中または置き換えに失敗しました:', lastError ? lastError.message : '不明なエラー');
      console.error('   Antigravity クライアントが起動中でファイルをロックしている可能性があります。元の状態のままインストールを中止しました。');
      process.exit(1);
    }

    if (fs.existsSync(swapOldAsar)) {
      try { fs.rmSync(swapOldAsar, { force: true }); } catch (_) {}
    }
    const residualStagedAsar = path.join(resourcesDir, 'app.asar.staged');
    if (fs.existsSync(residualStagedAsar)) {
      try { fs.rmSync(residualStagedAsar, { force: true }); } catch (_) {}
    }

    const metaPath = path.join(resourcesDir, '.antigravity_japanese_meta.json');
    const newAsarFp = getAsarFingerprint(asarPath);
    fs.writeFileSync(metaPath, JSON.stringify({ patched: true, patchedFingerprint: newAsarFp, timestamp: Date.now() }, null, 2), 'utf8');

    if (fs.existsSync(tempExtractDir)) {
      fs.rmSync(tempExtractDir, { recursive: true, force: true });
    }

    if (os.platform() === 'darwin') {
      console.log('🔏 [macOS] アプリケーションに再署名 (Ad-hoc codesign) しています...');
      const appPath = asarPath.substring(0, asarPath.indexOf('.app') + 4);
      try {
        execSync(`codesign --force --deep --sign - "${appPath}"`, { stdio: 'ignore' });
        console.log('✅ macOS 署名が完了しました');
      } catch (e) {
        console.warn('⚠️ codesign の自動再署名で警告が発生しました。起動時にエラーが出る場合はターミナルで実行してください: codesign --force --deep --sign - ' + appPath);
      }
    }

    console.log('\n🎉 ==============================================');
    console.log('🎉 日本語化パッチのインストールに成功しました！');
    console.log('🎉 Antigravity クライアントを完全に終了して再起動すると日本語UIが有効になります！');
    console.log('🎉 公式の英語表記に戻したい場合は、いつでも次を実行してください: node cli.js restore');
    console.log('🎉 ==============================================\n');
  } catch (err) {
    console.error('❌ app.asar の再構成に失敗しました:', err.message);
    if (fs.existsSync(tempUnpackedDir)) fs.rmSync(tempUnpackedDir, { recursive: true, force: true });
    if (fs.existsSync(tempExtractDir)) {
      fs.rmSync(tempExtractDir, { recursive: true, force: true });
    }
    if (fs.existsSync(tempNewAsar)) {
      fs.rmSync(tempNewAsar, { force: true });
    }
    process.exit(1);
  }
}

function restore(customPath) {
  console.log('🔍 Antigravity クライアントのパスを特定しています...');
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.error('❌ Antigravity のインストールパスが見つかりませんでした。');
    process.exit(1);
  }

  const resourcesDir = path.dirname(asarPath);
  const backupPath = path.join(resourcesDir, 'app.asar.bak');
  const metaPath = path.join(resourcesDir, '.antigravity_japanese_meta.json');
  const stagedPath = path.join(resourcesDir, 'app.asar.staged');

  if (!fs.existsSync(backupPath)) {
    console.error(`❌ 安全バックアップファイルが見つかりません: ${backupPath}。自動復元できません。`);
    process.exit(1);
  }

  const backupFpPath = path.join(resourcesDir, 'app.asar.bak.fingerprint');
  const isPatched = isAsarPatched(asarPath);
  const currentFp = getAsarFingerprint(asarPath);
  let prevFp = null;

  if (fs.existsSync(backupFpPath)) {
    try { prevFp = fs.readFileSync(backupFpPath, 'utf8').trim(); } catch (e) {}
  }

  if (!prevFp && fs.existsSync(backupPath)) {
    prevFp = getAsarFingerprint(backupPath);
    if (!isAsarPatched(backupPath) && prevFp) {
      try { fs.writeFileSync(backupFpPath, String(prevFp), 'utf8'); } catch (e) {}
    }
  }

  const isBakPatched = isAsarPatched(backupPath);

  if (!isPatched && prevFp && currentFp !== prevFp) {
    console.log('ℹ️ クライアントはすでに公式の新しいオリジナルバージョンへアップデートされているため、復元は不要です。');
    console.log('🧹 古いバックアップとメタデータを安全に削除しています...');
    if (fs.existsSync(backupPath)) fs.rmSync(backupPath, { force: true });
    if (fs.existsSync(backupFpPath)) fs.rmSync(backupFpPath, { force: true });
    if (fs.existsSync(metaPath)) fs.rmSync(metaPath, { force: true });
    if (fs.existsSync(stagedPath)) fs.rmSync(stagedPath, { force: true });
    console.log('\n✅ クライアントのバージョン保護が完了しました。現在の新しい公式オリジナル版はそのまま保持されます。\n');
    return;
  }

  if (!isPatched && isBakPatched) {
    console.warn('⚠️ [安全保護] バックアップファイルにパッチ痕跡があり、現在のクライアントは公式オリジナル版のため、上書き復元を禁止しました！');
    if (fs.existsSync(backupPath)) fs.rmSync(backupPath, { force: true });
    if (fs.existsSync(backupFpPath)) fs.rmSync(backupFpPath, { force: true });
    if (fs.existsSync(metaPath)) fs.rmSync(metaPath, { force: true });
    if (fs.existsSync(stagedPath)) fs.rmSync(stagedPath, { force: true });
    console.log('✅ 汚染された古いバックアップを削除し、現在の公式オリジナルクライアントを保持しました。\n');
    return;
  }

  if (!customPath && isProcessRunning()) {
    const shouldClose = confirmCloseClient('Antigravity');
    if (!shouldClose) {
      console.log('\nℹ️ 復元をキャンセルしました。作業を保存し Antigravity クライアントを終了してから再実行してください。');
      process.exit(0);
    }
    console.log('\n🔄 ファイルロック解放のためクライアントを安全に終了しています...');
    closeAntigravitySafely();
  }

  console.log(`📦 バックアップから元のファイルを復元しています: ${backupPath}`);
  // taskkill 后 Windows 文件锁可能延迟释放，对 EPERM/EBUSY 做跨平台重试
  try {
    let copyErr = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.copyFileSync(backupPath, asarPath);
        copyErr = null;
        break;
      } catch (e) {
        copyErr = e;
        if (e.code !== 'EPERM' && e.code !== 'EBUSY') throw e;
        if (attempt < 4) {
          try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400); } catch (_) {}
        }
      }
    }
    if (copyErr) throw copyErr;

    // 清除元数据与可能残留的预注入包
    if (fs.existsSync(metaPath)) fs.rmSync(metaPath, { force: true });
    if (fs.existsSync(stagedPath)) fs.rmSync(stagedPath, { force: true });

    console.log('\n✅ ==============================================');
    console.log('✅ 公式の元の英語版へ正常に復元しました！');
    console.log('✅ Antigravity クライアントを再起動すると反映されます。');
    console.log('✅ ==============================================\n');
  } catch (err) {
    if (err.code === 'EPERM' || err.code === 'EBUSY') {
      console.error('\n❌ ファイルが使用中です (EPERM): Antigravity クライアントを完全に終了してから復元を再実行してください。\n');
    } else {
      console.error('❌ 復元に失敗しました:', err.message);
    }
    process.exit(1);
  }
}

function status(customPath) {
  console.log('📊 Antigravity クライアントおよび日本語化状態を確認しています...\n');
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.log('❌ 状態: ローカルに Antigravity クライアントが見つかりませんでした。');
    return;
  }

  const resourcesDir = path.dirname(asarPath);
  const backupPath = path.join(resourcesDir, 'app.asar.bak');
  const hasBackup = fs.existsSync(backupPath);
  const running = isProcessRunning();

  console.log(`• プラットフォーム:   ${os.platform()} (${os.arch()})`);
  console.log(`• クライアント稼働: ${running ? '🟢 実行中' : '⚪ 停止中'}`);
  console.log(`• リソースパス:     ${asarPath}`);
  console.log(`• バックアップ:     ${hasBackup ? '✅ あり (' + backupPath + ')' : '⚠️ なし'}`);
  
  const patched = isAsarPatched(asarPath);
  const stagedPath = path.join(resourcesDir, 'app.asar.staged');
  const hasStaged = !patched && fs.existsSync(stagedPath);
  const statusLabel = patched
    ? '🟢 日本語化パッチ適用済み'
    : (hasStaged ? '🟡 事前注入待機中 (app.asar.staged が準備済み。クライアント終了後に自動適用されます)' : '⚪ オリジナル未変更状態');
  console.log(`• 日本語化状態:     ${statusLabel}`);

  const pluginDir = getGlobalPluginTargetDir();
  const hasPlugin = fs.existsSync(path.join(pluginDir, 'plugin.json'));
  console.log(`• 日本語プラグイン: ${hasPlugin ? '🟢 インストール済み (Rules & Skills 有効)' : '⚪ 未インストール'}`);

  const vsExtDir = findVsCodeExtensionDir(customPath);
  if (vsExtDir) {
    const vsPatched = isVsCodeExtensionPatched(vsExtDir);
    console.log(`• VS Code 拡張機能: ${vsPatched ? '🟢 日本語化済み (Webview プロキシ含む)' : '⚪ オリジナル未変更状態'} (${vsExtDir})`);
  } else {
    console.log('• VS Code 拡張機能: ⚪ ローカル拡張機能は検出されませんでした');
  }
  console.log('');
}

function isAsarPatched(asarPath) {
  try {
    if (!asarPath || !fs.existsSync(asarPath)) return false;
    const resourcesDir = path.dirname(asarPath);
    const metaPath = path.join(resourcesDir, '.antigravity_japanese_meta.json');
    const currentFp = getAsarFingerprint(asarPath);

    // 1. 【权威判据】优先匹配持久化 Hash/Manifest 清单
    if (fs.existsSync(metaPath)) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
        if (meta && meta.patchedFingerprint && meta.patchedFingerprint === currentFp) {
          return true;
        }
      } catch (e) {}
    }

    // 2. 【兜底判据】流式滑动窗口签名检索（最大 512KB 缓冲区，杜绝 30MB 堆外大内存分配）
    const fd = fs.openSync(asarPath, 'r');
    const stat = fs.fstatSync(fd);
    const targetSig = Buffer.from('Antigravity Japanese Localization Injection');
    const CHUNK_SIZE = 512 * 1024;
    const OVERLAP = targetSig.length;
    const maxScanSize = Math.min(stat.size, 30 * 1024 * 1024);
    let offset = 0;
    let found = false;
    const buf = Buffer.alloc(CHUNK_SIZE + OVERLAP);

    try {
      while (offset < maxScanSize) {
        const bytesToRead = Math.min(CHUNK_SIZE, maxScanSize - offset);
        const bytesRead = fs.readSync(fd, buf, 0, bytesToRead, offset);
        if (bytesRead <= 0) break;
        if (buf.subarray(0, bytesRead).includes(targetSig)) {
          found = true;
          break;
        }
        if (bytesRead < bytesToRead) break;
        offset += bytesToRead;
        // 如果不是最后一块，将末尾 OVERLAP 字节回退，防止签名被块边界切断
        if (offset < maxScanSize && offset >= OVERLAP) {
          offset -= OVERLAP;
        }
      }
    } finally {
      fs.closeSync(fd);
    }
    return found;
  } catch (e) {
    return false;
  }
}

function launch(customPath) {
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.error('❌ Antigravity のインストールパスが見つかりませんでした。');
    process.exit(1);
  }

  console.log('🚀 [自己修復ランチャー] クライアントの日本語化状態を確認しています...');
  if (!isAsarPatched(asarPath)) {
    console.log('⚡ 公式アップデートによる上書きを検出しました。日本語化パッチを自動的に再適用しています...');
    install(customPath);
    console.log('✅ 自動修復と注入が完了しました！');
  } else {
    console.log('🟢 日本語化パッチは正常に有効です。');
  }

  console.log('🚀 Antigravity クライアントを起動しています...');
  const { spawn } = require('child_process');

  if (process.platform === 'win32') {
    const appDir = path.dirname(path.dirname(asarPath));
    const exePath = path.join(appDir, 'Antigravity.exe');
    if (fs.existsSync(exePath)) {
      const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
      child.unref();
      console.log('✨ クライアントを起動しました。');
    }
  } else if (process.platform === 'darwin') {
    const appIndex = asarPath.indexOf('.app');
    const appPath = appIndex !== -1 ? asarPath.substring(0, appIndex + 4) : '/Applications/Antigravity.app';
    try {
      const child = spawn('open', ['-a', appPath], { detached: true, stdio: 'ignore' });
      child.on('error', () => {
        spawn('open', ['-a', 'Antigravity'], { detached: true, stdio: 'ignore' }).unref();
      });
      child.unref();
      console.log('✨ クライアントを起動しました。');
    } catch (e) {
      try { execSync(`open -a "${appPath}" || open -a "Antigravity" || true`, { stdio: 'ignore' }); } catch (_) {}
      console.log('✨ クライアントを起動しました。');
    }
  } else {
    try {
      const child = spawn('antigravity', [], { detached: true, stdio: 'ignore' });
      child.on('error', () => {
        spawn('google-antigravity', [], { detached: true, stdio: 'ignore' }).unref();
      });
      child.unref();
      console.log('✨ クライアントを起動しました。');
    } catch (e) {}
  }
}

function watch(customPath) {
  const asarPath = findAsarPath(customPath);
  if (!asarPath) {
    console.error('❌ Antigravity のインストールパスが見つかりませんでした。');
    process.exit(1);
  }

  console.log('👀 [自動監視デーモン] 起動しました！Antigravity のアップデートを監視しています...');
  console.log(`📁 監視対象パス: ${asarPath}`);
  console.log('💡 公式の自動アップデートでファイルが上書きされた場合、自動的に日本語化を再適用します。\n');

  const resourcesDir = path.dirname(asarPath);
  let debounceTimer = null;

  fs.watch(resourcesDir, (eventType, filename) => {
    if (filename && filename.toLowerCase().includes('app.asar')) {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!isProcessRunning() && !isAsarPatched(asarPath)) {
          console.log('\n🔔 app.asar の変更（未パッチ状態）を検出しました（公式アップデートが適用された可能性があります）');
          console.log('⚡ 日本語化パッチを自動的に再適用しています...');
          try {
            install(customPath);
            console.log('🎉 自動再適用に成功しました！\n');
          } catch (e) {
            console.error('⚠️ 自動再適用中にエラーが発生しました:', e.message);
          }
        }
      }, 2000);
    }
  });
}

function getGlobalPluginTargetDir() {
  if (process.env.AGY_PLUGIN_DIR) {
    return process.env.AGY_PLUGIN_DIR;
  }
  const homedir = os.homedir();
  return path.join(homedir, '.gemini', 'config', 'plugins', 'japanese-toolkit');
}

function installPlugin() {
  console.log('🔌 Antigravity コミュニティ日本語エージェントプラグインをインストールしています...');
  const srcPluginDir = path.join(PROJECT_ROOT, 'plugins', 'japanese-toolkit');
  const targetDir = getGlobalPluginTargetDir();
  
  if (!fs.existsSync(srcPluginDir)) {
    console.error('❌ プラグインのソースディレクトリが見つかりません:', srcPluginDir);
    return;
  }
  
  const parentDir = path.dirname(targetDir);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true });
  }
  
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  
  fs.cpSync(srcPluginDir, targetDir, { recursive: true });
  console.log(`✅ プラグインをグローバルディレクトリにインストールしました: ${targetDir}`);
  console.log('🎉 エージェント日本語インタラクションルール (Rules) とローカライズ診断スキル (Skills) が利用可能になりました！\n');
}

function uninstallPlugin() {
  console.log('🔌 Antigravity コミュニティ日本語エージェントプラグインをアンインストールしています...');
  const targetDir = getGlobalPluginTargetDir();
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
    console.log(`✅ グローバルディレクトリからプラグインを削除しました: ${targetDir}\n`);
  } else {
    console.log('ℹ️ グローバルプラグインディレクトリに該当プラグインが見つかりません。\n');
  }
}

function applyStagedWhenUnlocked(customPath) {
  const asarPath = findAsarPath(customPath);
  if (!asarPath) process.exit(0);
  const resourcesDir = path.dirname(asarPath);
  const stagedAsar = path.join(resourcesDir, 'app.asar.staged');
  const swapOldAsar = path.join(resourcesDir, 'app.asar.swap-old');
  const metaPath = path.join(resourcesDir, '.antigravity_japanese_meta.json');

  let ticks = 0;
  const maxTicks = 144000; // 最多静默守候 12 小时 (300ms * 144000)
  const timer = setInterval(() => {
    ticks++;
    if (ticks > maxTicks || !fs.existsSync(stagedAsar)) {
      clearInterval(timer);
      process.exit(0);
    }
    if (!isProcessRunning()) {
      clearInterval(timer);
      let swapped = false;
      for (let attempt = 0; attempt < 10; attempt++) {
        try {
          if (!swapped && fs.existsSync(asarPath)) {
            if (fs.existsSync(swapOldAsar)) fs.rmSync(swapOldAsar, { force: true });
            fs.renameSync(asarPath, swapOldAsar);
            swapped = true;
          }
          fs.renameSync(stagedAsar, asarPath);
          if (fs.existsSync(swapOldAsar)) {
            try { fs.rmSync(swapOldAsar, { force: true }); } catch (_) {}
          }
          const newFp = getAsarFingerprint(asarPath);
          fs.writeFileSync(metaPath, JSON.stringify({ patched: true, patchedFingerprint: newFp, timestamp: Date.now() }, null, 2), 'utf8');
          break;
        } catch (err) {
          if (attempt < 9) {
            try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150); } catch (_) {}
          } else if (swapped && !fs.existsSync(asarPath) && fs.existsSync(swapOldAsar)) {
            try { fs.renameSync(swapOldAsar, asarPath); } catch (_) {}
          }
        }
      }
      process.exit(0);
    }
  }, 300);
}

// CLI Routing
if (require.main === module) {
  const args = process.argv.slice(2);
  const command = args[0] || 'help';

  let customPath = null;
  const pathArgIdx = args.indexOf('--path');
  if (pathArgIdx !== -1) {
    if (!args[pathArgIdx + 1] || args[pathArgIdx + 1].startsWith('-')) {
      console.error('❌ --path の後にはクライアントまたは拡張機能のパスを指定する必要があります。');
      process.exit(1);
    }
    customPath = args[pathArgIdx + 1];
  }

  switch (command) {
    case 'install':
    case 'patch': {
      const vsExtDir = findVsCodeExtensionDir(customPath);
      const asarPath = customPath && vsExtDir ? null : findAsarPath(customPath);
      if (asarPath) install(customPath);
      else console.log('ℹ️ デスクトップクライアントが検出されなかったため、デスクトップパッチをスキップします。');
      if (args.includes('--with-plugin')) {
        installPlugin();
      }
      try {
        if (vsExtDir) {
          console.log('\n📦 [連携処理] ローカルの VS Code 拡張機能を検出しました。日本語化を適用しています...');
          const vsRes = installVsCodePatch(vsExtDir);
          if (vsRes.success) {
            console.log(`✅ [連携処理] ${vsRes.message}`);
          } else {
            console.error(`❌ [連携処理] ${vsRes.message}`);
            process.exitCode = 1;
          }
        }
      } catch (vsErr) {
        console.error('❌ [連携処理] VS Code 拡張機能へのパッチ適用に失敗しました:', vsErr.message);
        process.exitCode = 1;
      }
      if (!asarPath && !vsExtDir && !args.includes('--with-plugin')) {
        console.error('❌ 日本語化パッチを適用可能なクライアントまたは VS Code 拡張機能が見つかりませんでした。');
        process.exitCode = 1;
      }
      break;
    }
    case 'apply-staged':
      applyStagedWhenUnlocked(customPath);
      break;
    case 'install-plugin':
    case 'plugin:install':
      installPlugin();
      break;
    case 'uninstall-plugin':
    case 'plugin:uninstall':
      uninstallPlugin();
      break;
    case 'restore':
    case 'uninstall': {
      const vsExtDir = findVsCodeExtensionDir(customPath);
      const asarPath = customPath && vsExtDir ? null : findAsarPath(customPath);
      if (asarPath) restore(customPath);
      if (!customPath) uninstallPlugin();
      try {
        if (vsExtDir && isVsCodeExtensionPatched(vsExtDir)) {
          console.log('\n🔄 [連携処理] 日本語化された VS Code 拡張機能を検出しました。公式の元の状態へ復元しています...');
          const vsRes = restoreVsCodePatch(vsExtDir);
          if (vsRes.success) {
            console.log(`✅ [連携処理] ${vsRes.message}`);
          } else {
            console.error(`❌ [連携処理] ${vsRes.message}`);
            process.exitCode = 1;
          }
        }
      } catch (err) {
        console.error('❌ [連携処理] VS Code 拡張機能の復元に失敗しました:', err.message);
        process.exitCode = 1;
      }
      break;
    }
    case 'install:vscode':
    case 'install-vscode':
    case 'vscode:install': {
      console.log('📦 VS Code 拡張機能 (Google Antigravity) に日本語化を適用しています...');
      const res = installVsCodePatch(customPath);
      if (res.success) {
        console.log(`✅ ${res.message}`);
      } else {
        console.error(`❌ ${res.message}`);
        process.exit(1);
      }
      break;
    }
    case 'restore:vscode':
    case 'restore-vscode':
    case 'vscode:restore': {
      console.log('🔄 VS Code 拡張機能 (Google Antigravity) を公式の元の状態へ復元しています...');
      const res = restoreVsCodePatch(customPath);
      if (res.success) {
        console.log(`✅ ${res.message}`);
      } else {
        console.error(`❌ ${res.message}`);
        process.exit(1);
      }
      break;
    }
    case 'status:vscode':
    case 'vscode:status': {
      const extDir = findVsCodeExtensionDir(customPath);
      if (!extDir) {
        console.log('ℹ️ VS Code の Google Antigravity 拡張機能ディレクトリが見つかりませんでした。');
      } else {
        const patched = isVsCodeExtensionPatched(extDir);
        console.log(`📁 拡張機能パス: ${extDir}`);
        console.log(`🌐 日本語化状態: ${patched ? '✅ 日本語化済み (Patched)' : '⚪ 未変更 (Unpatched)'}`);
      }
      break;
    }
    case 'check':
    case 'preflight':
      console.log('=== 事前環境ヘルスチェック (Pre-flight Health Check) ===\n');
      const preflightRes = runPreflightCheck(customPath);
      for (const c of preflightRes.checks) {
        const icon = c.passed ? '✅' : (c.critical ? '❌' : '⚠️');
        console.log(`  ${icon} [${c.name}]: ${c.detail}`);
      }
      if (preflightRes.allPassed) {
        console.log('\n🎉 すべての必須前提条件が整っています。そのままインストール可能です！');
      } else {
        console.log('\n❌ 一部の必須前提条件を満たしていません。上記のメッセージを確認して環境を調整してください。');
      }
      break;
    case 'status':
      status(customPath);
      break;
    case 'launch':
      launch(customPath);
      break;
    case 'watch':
    case 'daemon':
      watch(customPath);
      break;
    case 'help':
    default:
      console.log(`
Antigravity コミュニティ日本語化ツール (Antigravity Japanese Localization)

使い方:
  node cli.js install              # 検出されたデスクトップクライアントおよび VS Code 拡張機能に日本語化パッチを適用
  node cli.js restore              # クライアントを復元（公式の英語オリジナル状態に戻す）
  node cli.js status               # 現在のクライアントおよび日本語化状態を確認
  node cli.js install:vscode       # VS Code 拡張機能 (Google Antigravity) に日本語化パッチを適用
  node cli.js restore:vscode       # VS Code 拡張機能を復元（公式の英語オリジナル状態に戻す）
  node cli.js status:vscode        # VS Code 拡張機能の日本語化状態を確認
  node cli.js install-plugin       # Antigravity コミュニティ日本語プラグインをインストール
  node cli.js uninstall-plugin     # コミュニティ日本語プラグインをアンインストール
  node cli.js check                # 事前環境ヘルスチェック (Node バージョン、NPX、クライアントパスとプロセス)
  node cli.js launch               # 自己修復起動（アップデートによる上書きを検出し自動で再適用して起動）
  node cli.js watch                # デーモンモード（公式更新をバックグラウンド監視し、自動で再日本語化）
  node cli.js install --path <dir> # カスタムのクライアントまたは拡張機能パスを指定

オプション:
  --path <path>    Antigravity のインストールディレクトリ、app.asar、または VS Code 拡張機能パスを指定
  --with-plugin    install 実行時にコミュニティプラグインも同時にインストール
`);
      break;
  }
}

module.exports = {
  getCandidateAsarPaths,
  findAsarPath,
  tryRecoverSwappedAsar,
  isAsarPatched,
  getAsarFingerprint,
  runPreflightCheck,
  patchMenuFile,
  patchMainFile,
  patchTrayFile,
  patchWslFile,
  patchProvisionSplashFile,
  patchIpcHandlersFile,
  confirmCloseClient,
  closeAntigravitySafely,
  isProtectedEnvironment,
  findVsCodeExtensionDir,
  isVsCodeExtensionPatched,
  installVsCodePatch,
  restoreVsCodePatch
};
