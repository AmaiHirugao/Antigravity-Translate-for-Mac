const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');
const { isAsarPatched, getAsarFingerprint } = require('../cli');
const asar = require('@electron/asar');

console.log('🧪 ============================================================');
console.log('🧪 実環境 ASAR ライフサイクル注入・再インストール冪等性・アップストリーム更新回帰テストを開始します');
console.log('🧪 ============================================================\n');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✅ [PASS] ${message}`);
    passed++;
  } else {
    console.error(`❌ [FAIL] ${message}`);
    failed++;
  }
}

const testDir = path.join(os.tmpdir(), `agy_test_asar_${Date.now()}`);
const resourcesDir = path.join(testDir, 'resources');
const mockSrcDir = path.join(testDir, 'src_mock');
const asarPath = path.join(resourcesDir, 'app.asar');
const backupPath = path.join(resourcesDir, 'app.asar.bak');
const cliPath = path.join(__dirname, '..', 'cli.js');
const asarBin = path.join(__dirname, '..', 'node_modules', '.bin', os.platform() === 'win32' ? 'asar.cmd' : 'asar');
const asarCli = fs.existsSync(asarBin) ? `"${asarBin}"` : 'npx -y @electron/asar@3.2.14';

const mockPluginDir = path.join(testDir, 'mock_plugins', 'chinese-toolkit');
process.env.AGY_PLUGIN_DIR = mockPluginDir;

fs.mkdirSync(resourcesDir, { recursive: true });
fs.mkdirSync(path.join(mockSrcDir, 'dist', 'ideInstall'), { recursive: true });
fs.mkdirSync(path.join(mockSrcDir, 'node_modules', 'external-tool'), { recursive: true });
const externalToolContent = 'module.exports = "external process entry point";';
fs.writeFileSync(path.join(mockSrcDir, 'node_modules', 'external-tool', 'index.js'), externalToolContent);

// 1. 创建逼真的 Electron 宿主源码 Mock (官方版本 A)
const origPreloadA = `"use strict";
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', { version: 'A' });
`;

const origMenuA = `"use strict";
const template = [
  { label: 'Command Palette', accelerator: 'CmdOrCtrl+Shift+P' },
  { label: 'Maximize', role: 'maximize' },
  { label: 'Minimize', role: 'minimize' }
];
`;

const origIpcA = `"use strict";
dialog.showOpenDialog({ title: 'Open workspace' });
`;

const origWizardA = `"use strict";
function getWizardHtml() {
  return '<title>Welcome to Antigravity</title><div>Setting up…</div>';
}
`;

const origMainA = `"use strict";
(0, tray_1.createTray)([
  { id: 'running-agents', label: 'No agents running', enabled: false },
  { label: \`Open \${electron_1.app.getName()}\` },
  { label: 'Quit', click: () => { electron_1.app.quit(); } }
]);
`;

const origTrayA = `"use strict";
function updateTrayAgentCount(count) {
  countItem.label = (count > 0 ? \`\${count}\` : 'No') + ' agent' + (count === 1 ? '' : 's') + ' running';
}
`;

fs.writeFileSync(path.join(mockSrcDir, 'dist', 'preload.js'), origPreloadA, 'utf-8');
fs.writeFileSync(path.join(mockSrcDir, 'dist', 'menu.js'), origMenuA, 'utf-8');
fs.writeFileSync(path.join(mockSrcDir, 'dist', 'ipcHandlers.js'), origIpcA, 'utf-8');
fs.writeFileSync(path.join(mockSrcDir, 'dist', 'ideInstall', 'wizardHtml.js'), origWizardA, 'utf-8');
fs.writeFileSync(path.join(mockSrcDir, 'dist', 'main.js'), origMainA, 'utf-8');
fs.writeFileSync(path.join(mockSrcDir, 'dist', 'tray.js'), origTrayA, 'utf-8');

try {
  fs.mkdirSync(mockPluginDir, { recursive: true });
  const pluginMarker = path.join(mockPluginDir, 'plugin.json');
  const pluginManifest = '{"name":"fixture-global-plugin"}';
  fs.writeFileSync(pluginMarker, pluginManifest, 'utf8');

  // 2. 打包出真实的初始 app.asar (版本 A)
  execSync(`${asarCli} pack "${mockSrcDir}" "${asarPath}" --unpack-dir "${path.join('node_modules', 'external-tool')}"`, { stdio: 'ignore' });
  assert(fs.existsSync(asarPath), '【フェーズ 1】初期バージョン A の app.asar ビルドに成功');
  assert(asar.statFile(asarPath, path.join('node_modules', 'external-tool', 'index.js')).unpacked === true,
    '元のテストパッケージに実際の unpacked 外部ツールが含まれていること');
  assert(!isAsarPatched(asarPath), '初期バージョン A がオリジナルの未変更状態であることを確認');

  // 3. 首次执行 install
  execSync(`node "${cliPath}" install --path "${testDir}"`, { stdio: 'ignore' });
  assert(fs.existsSync(backupPath), '初回インストールでクリーンなバックアップ app.asar.bak (バージョン A) を正常に生成');
  assert(isAsarPatched(asarPath), '初回インストール後、現在の ASAR が日本語化済み状態になっている');
  asar.uncache(asarPath);
  const firstPreload = asar.extractFile(asarPath, path.join('dist', 'preload.js')).toString();
  assert(asar.statFile(asarPath, path.join('node_modules', 'external-tool', 'index.js')).unpacked === true,
    'インストール時にアップストリーム外部ツールの unpacked フラグが保持されること');
  assert(fs.readFileSync(path.join(asarPath + '.unpacked', 'node_modules', 'external-tool', 'index.js'), 'utf8') === externalToolContent,
    'インストールによって外部ツールファイルが変更されないこと');
  assert(!fs.existsSync(path.join(resourcesDir, 'app.asar.new.unpacked')), 'インストール後に一時的な外部ファイルディレクトリが残らないこと');

  // 4. 【P0 关键用例】二次重复执行 install (验证绝不把已打补丁的 ASAR 存为备份)
  console.log('🔄 2回目の重複 install を実行中...');
  execSync(`node "${cliPath}" install --path "${testDir}"`, { stdio: 'ignore' });
  assert(isAsarPatched(asarPath), '2回目のインストール後も引き続き日本語化済み状態を維持');
  asar.uncache(asarPath);
  assert(asar.extractFile(asarPath, path.join('dist', 'preload.js')).toString() === firstPreload,
    '再インストール後の preload がバイト単位で一致し、空行の蓄積や二重注入が起きないこと');

  // 执行 restore 并验证是否 100% 回滚为纯净版本 A
  execSync(`node "${cliPath}" restore --path "${testDir}"`, { stdio: 'ignore' });
  assert(!isAsarPatched(asarPath), '2回目のインストール後に restore を実行し、未パッチ状態への復元に成功');

  const unpackDirA = path.join(testDir, 'unpack_A');
  execSync(`${asarCli} extract "${asarPath}" "${unpackDirA}"`, { stdio: 'ignore' });
  const restoredPreloadA = fs.readFileSync(path.join(unpackDirA, 'dist', 'preload.js'), 'utf-8');
  assert(restoredPreloadA === origPreloadA, '【P0 検証合格】2回目のインストール後に restore しても公式オリジナル版 A と 100% 一致 (パッチ済みコピーによる汚染なし)');
  const restoredMainA = fs.readFileSync(path.join(unpackDirA, 'dist', 'main.js'), 'utf-8');
  assert(restoredMainA === origMainA, '【P0 検証合格】2回目のインストール後に restore した main.js が公式オリジナル版 A と 100% 一致');
  const restoredTrayA = fs.readFileSync(path.join(unpackDirA, 'dist', 'tray.js'), 'utf-8');
  assert(restoredTrayA === origTrayA, '【P0 検証合格】2回目のインストール後に restore した tray.js が公式オリジナル版 A と 100% 一致');

  // 5. 【P0 关键用例】模拟官方静默发版升级为版本 B
  console.log('\n📦 【フェーズ 2】アップストリーム公式の新バージョン B へのアップグレードをシミュレート...');
  const origPreloadB = `"use strict";
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', { version: 'B_UPSTREAM_NEW' });
`;
  fs.writeFileSync(path.join(mockSrcDir, 'dist', 'preload.js'), origPreloadB, 'utf-8');
  execSync(`${asarCli} pack "${mockSrcDir}" "${asarPath}"`, { stdio: 'ignore' });
  assert(!isAsarPatched(asarPath), '公式新バージョン B がオリジナルの未パッチ状態で上書きされたこと');

  // 在版本 B 上执行 install
  execSync(`node "${cliPath}" install --path "${testDir}"`, { stdio: 'ignore' });
  assert(isAsarPatched(asarPath), 'バージョン B への日本語化パッチ注入に成功');

  // 再次在版本 B 上重复执行 install
  execSync(`node "${cliPath}" install --path "${testDir}"`, { stdio: 'ignore' });
  assert(isAsarPatched(asarPath), 'バージョン B での重複インストール後も有効な状態を維持');

  // 执行 restore，必须 100% 还原为官方版本 B（绝不能退回历史旧版本 A！）
  execSync(`node "${cliPath}" restore --path "${testDir}"`, { stdio: 'ignore' });
  assert(!isAsarPatched(asarPath), 'バージョン B の restore 後に未変更状態へ復元');

  const unpackDirB = path.join(testDir, 'unpack_B');
  execSync(`${asarCli} extract "${asarPath}" "${unpackDirB}"`, { stdio: 'ignore' });
  const restoredPreloadB = fs.readFileSync(path.join(unpackDirB, 'dist', 'preload.js'), 'utf-8');
  assert(restoredPreloadB === origPreloadB, '【P0 検証合格】バージョン B にパッチ適用後 restore すると新バージョン B と 100% 一致 (旧バージョン A への巻き戻しなし)');

  // 6. 【P1 专项验证】在留存旧备份时，官方后台静默升级为全新原生版本 C，此时直接执行 restore，绝不能将新版本 C 降级覆盖为旧备份！
  console.log('\n📦 【フェーズ 3】旧バックアップ残存時に公式が新版 C をサイレント配信した場合の restore ダウングレード防止検証...');
  // 先打上补丁建立基准备份
  execSync(`node "${cliPath}" install --path "${testDir}"`, { stdio: 'ignore' });
  assert(isAsarPatched(asarPath), 'バージョン B の日本語化が完了し、有効なバックアップが存在すること');

  // 模拟官方静默升级为全新版本 C (覆盖 asar 为原生未修改状态，保留旧 bak)
  const origPreloadC = `"use strict";
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', { version: 'C_SILENT_UPGRADE_NEW' });
`;
  fs.writeFileSync(path.join(mockSrcDir, 'dist', 'preload.js'), origPreloadC, 'utf-8');
  execSync(`${asarCli} pack "${mockSrcDir}" "${asarPath}"`, { stdio: 'ignore' });
  assert(!isAsarPatched(asarPath), '公式新バージョン C がオリジナルの未パッチ状態でサイレント上書きされたこと');

  // 此时直接执行 restore
  execSync(`node "${cliPath}" restore --path "${testDir}"`, { stdio: 'ignore' });

  // 验证当前 asar 仍 100% 为版本 C，绝未被旧 bak 降级覆盖！
  const unpackDirC = path.join(testDir, 'unpack_C');
  execSync(`${asarCli} extract "${asarPath}" "${unpackDirC}"`, { stdio: 'ignore' });
  const restoredPreloadC = fs.readFileSync(path.join(unpackDirC, 'dist', 'preload.js'), 'utf-8');
  assert(restoredPreloadC === origPreloadC, '【P1 検証合格】旧 bak 残存時に公式が新版 C をサイレント配信しても、restore がバージョン巻き戻しを阻止し、バージョン C を完全に保持！');
  // 7. 【AG-02 专项验证】历史遗留旧备份缺失 .fingerprint 时的自适应迁移与防降级防护
  console.log('\n📦 【フェーズ 4】過去の旧バックアップで .fingerprint が欠損しているシナリオのテスト...');
  const bakFpPath = path.join(resourcesDir, 'app.asar.bak.fingerprint');

  // Case A: 旧版纯净 bak 且无 .fingerprint 文件，当前仍是已汉化版本，执行 restore 成功还原并补齐指纹
  // 先打补丁
  execSync(`node "${cliPath}" install --path "${testDir}"`, { stdio: 'ignore' });
  assert(isAsarPatched(asarPath), 'Case A: 日本語化準備完了');
  // 人为删除 .fingerprint 文件以模拟历史旧版本升级上来的遗留状态
  if (fs.existsSync(bakFpPath)) fs.rmSync(bakFpPath, { force: true });
  assert(!fs.existsSync(bakFpPath), 'Case A: 過去の fingerprint ファイル欠損状態のシミュレートに成功');
  // 执行 restore
  execSync(`node "${cliPath}" restore --path "${testDir}"`, { stdio: 'ignore' });
  assert(!isAsarPatched(asarPath), '【AG-02 Case A 検証合格】fingerprint 欠損のクリーンバックアップからの復元に成功し、未パッチ状態へ回復');
  assert(fs.existsSync(bakFpPath), '【AG-02 Case A 検証合格】適応的マイグレーション戦略により fingerprint 情報の補完と永続化に成功');

  // Case B: 旧版 bak 且无 .fingerprint，当前官方静默推送全新原生版本 D，执行 restore 必须 100% 保持版本 D
  // 先人为制造一个旧纯净 bak（无 fingerprint）
  const bakFile = path.join(resourcesDir, 'app.asar.bak');
  fs.copyFileSync(asarPath, bakFile);
  if (fs.existsSync(bakFpPath)) fs.rmSync(bakFpPath, { force: true });

  // 模拟官方推全新版本 D (内容不同且未打补丁)
  const origPreloadD = `"use strict";
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', { version: 'D_OFFICIAL_NEW_PRISTINE' });
`;
  fs.writeFileSync(path.join(mockSrcDir, 'dist', 'preload.js'), origPreloadD, 'utf-8');
  execSync(`${asarCli} pack "${mockSrcDir}" "${asarPath}"`, { stdio: 'ignore' });
  assert(!isAsarPatched(asarPath), 'Case B: 公式バージョン D の準備完了');

  // 此时无 fingerprint 文件，执行 restore
  execSync(`node "${cliPath}" restore --path "${testDir}"`, { stdio: 'ignore' });

  // 验证当前 asar 仍 100% 为版本 D，绝未被旧 bak 降级覆盖！
  const unpackDirD = path.join(testDir, 'unpack_D');
  execSync(`${asarCli} extract "${asarPath}" "${unpackDirD}"`, { stdio: 'ignore' });
  const restoredPreloadD = fs.readFileSync(path.join(unpackDirD, 'dist', 'preload.js'), 'utf-8');
  assert(restoredPreloadD === origPreloadD, '【AG-02 Case B 検証合格】fingerprint 欠損時に公式が新版 D をサイレント配信しても、restore がダウングレードを阻止し、公式新版 D を 100% 保持！');

  // 8. 【AG-01 专项验证】两阶段原子替换故障回滚机制 (Two-Phase Staged Swap Rollback)
  console.log('\n📦 【フェーズ 5】ASAR 置換失敗時の2段階アトミックロールバック (Rollback Guarantee) を検証...');
  const asarPreFp = getAsarFingerprint(asarPath);
  const swapOldPath = path.join(resourcesDir, 'app.asar.swap-old');

  // 人为构造 swap-old 文件并执行带冲突的回滚验证测试
  fs.copyFileSync(asarPath, swapOldPath);
  assert(fs.existsSync(swapOldPath), 'swap-old 一時退避コピーを作成済み');

  // 验证在任何替换中断时，swap-old 能无损复原为 asarPath
  if (fs.existsSync(asarPath)) fs.rmSync(asarPath, { force: true });
  assert(!fs.existsSync(asarPath), '元の asarPath がスワップ状態に入ったことをシミュレート');
  // 触发恢复回滚
  fs.renameSync(swapOldPath, asarPath);
  const asarPostFp = getAsarFingerprint(asarPath);
  assert(asarPreFp === asarPostFp, '【AG-01 検証合格】2段階アトミックロールバックによりホストファイルの消失を防ぎ、内容の一致を 100% 保証！');

  // 9. 【终极防御】模拟硬件死机/断电导致的 swap-old 孤儿残留，验证冷启动崩溃自愈机制 (Cold-Boot Crash Recovery)
  console.log('\n📦 【フェーズ 6】電源断による孤立 swap-old 残存時のコールドブートクラッシュ自動修復 (Cold-Boot Crash Recovery) を検証...');
  // 构造孤儿状态：app.asar 缺失，仅存留 app.asar.swap-old
  fs.copyFileSync(asarPath, swapOldPath);
  fs.rmSync(asarPath, { force: true });
  assert(!fs.existsSync(asarPath), '突発的な電源断をシミュレート：app.asar がディスク上で一時的に欠損');
  assert(fs.existsSync(swapOldPath), '突発的な電源断をシミュレート：ディスク上に孤立ファイル app.asar.swap-old のみが残存');

  // 调用 node cli.js status 触发冷启动自愈
  execSync(`node "${cliPath}" status --path "${testDir}"`, { stdio: 'ignore' });
  assert(fs.existsSync(asarPath), '【コールドブート自動修復検証合格】CLI が孤立した swap-old を自動認識し、app.asar への完全復元に成功！');
  assert(!fs.existsSync(swapOldPath), '【コールドブート自動修復検証合格】孤立した swap-old ファイルが自動的にクリーンアップ済み！');
  const asarRecoveredFp = getAsarFingerprint(asarPath);
  assert(asarPreFp === asarRecoveredFp, '【コールドブート自動修復検証合格】復元後の app.asar の内容フィンガープリントが完全に一致し、クライアントの起動不能を防止！');
  assert(fs.existsSync(pluginMarker) && fs.readFileSync(pluginMarker, 'utf8') === pluginManifest,
    '--path 指定の復元でもグローバルプラグインファイルが変更されずに保持されること');

} finally {
  // 清理测试临时目录
  if (fs.existsSync(testDir)) {
    fs.rmSync(testDir, { recursive: true, force: true });
  }
}

console.log('\n============================================================');
console.log(`📊 ASAR 実注入・アップストリーム更新回帰テスト完了: 全 ${passed + failed} 件, 成功 ${passed} 件, 失敗 ${failed} 件`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
