/**
 * 軽量静的構文およびモジュールコンパイルチェック (Syntax & Safety Gate)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('🧪 ============================================================');
console.log('🧪 軽量静的構文・モジュールコンパイルチェックを開始 (Syntax & Safety Check)');
console.log('🧪 ============================================================\n');

const filesToCheck = [
  'cli.js',
  'core/i18n-runtime.js',
  'test/verify.js',
  'test/test-screenshots.js',
  'test/test-menu-and-titles.js',
  'test/test-proofread-integrity.js',
  'test/test-detector-live.js',
  'test/test-asar-lifecycle.js'
];

let hasError = false;

for (const relPath of filesToCheck) {
  const fullPath = path.join(__dirname, '..', relPath);
  if (!fs.existsSync(fullPath)) continue;

  try {
    const code = fs.readFileSync(fullPath, 'utf8');
    new vm.Script(code, { filename: relPath });
    console.log(`✅ [PASS] ${relPath} 構文解析とスクリプトコンパイルに合格`);
  } catch (err) {
    console.error(`❌ [FAIL] ${relPath} コンパイル失敗:`, err.message);
    hasError = true;
  }
}

if (hasError) {
  console.error('\n❌ 静的構文チェックでエラーが検出されたため、処理を中止します！');
  process.exit(1);
} else {
  console.log('\n🎉 すべてのコアスクリプトの静的構文チェックが 100% PASS しました！\n');
}
