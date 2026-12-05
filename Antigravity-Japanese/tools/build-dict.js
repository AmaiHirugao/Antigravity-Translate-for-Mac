#!/usr/bin/env node

/**
 * Antigravity Chinese Dictionary Compiler & Security Gate
 * 词典三层分层构建管线与质量守卫门禁
 *
 * 门禁机制：
 * 1. 【ASCII Key Barrier】严格拦截 exact 字典中混入汉字 Key（防止中英混排中间态残片死灰复燃）
 * 2. 【Duplicate Key Guard】跨文件键名唯一性冲突检查
 * 3. 【Capture-Group Invariant Guard】捕获组守恒检查（语法合规、捕获数对齐、杜绝双斜杠转义残废）
 * 4. 【Dual Output】编译生成 dist/zh-CN.bundle.json 并无缝同步覆盖 dict/zh-CN.json（向后兼容）
 */

const fs = require('fs');
const path = require('path');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(PROJECT_ROOT, 'dict', 'src');
const CORE_DIR = path.join(SRC_DIR, 'core');
const CTX_DIR = path.join(SRC_DIR, 'ctx');
const RULES_DIR = path.join(SRC_DIR, 'rules');
const DIST_DIR = path.join(PROJECT_ROOT, 'dist');
const BUNDLE_PATH = path.join(DIST_DIR, 'ja.bundle.json');
const COMPAT_DICT_PATH = path.join(PROJECT_ROOT, 'dict', 'ja.json');

console.log('🏗️  === Antigravity 日本語化3層辞書ビルドパイプラインを開始 ===\n');

let errorCount = 0;
function logError(msg) {
  console.error(`❌ [ビルドエラー] ${msg}`);
  errorCount++;
}

// 辅助：统计正则中的真实捕获组数量（忽略 (?:...), (?=...), (?!...), (?<=...), (?<!...) 以及转义括号 \(）
function countCaptureGroups(regexStr) {
  let count = 0;
  let inCharClass = false;
  for (let i = 0; i < regexStr.length; i++) {
    const ch = regexStr[i];
    const prev = i > 0 ? regexStr[i - 1] : '';
    if (ch === '\\') {
      i++; // 跳过转义字符
      continue;
    }
    if (ch === '[' && prev !== '\\') {
      inCharClass = true;
      continue;
    }
    if (ch === ']' && prev !== '\\' && inCharClass) {
      inCharClass = false;
      continue;
    }
    if (!inCharClass && ch === '(' && prev !== '\\') {
      const lookahead = regexStr.slice(i, i + 4);
      // 检查非捕获或断言
      if (lookahead.startsWith('(?:') ||
          lookahead.startsWith('(?=') ||
          lookahead.startsWith('(?!') ||
          lookahead.startsWith('(?<=') ||
          lookahead.startsWith('(?<!') ||
          lookahead.startsWith('(?=')) {
        continue;
      }
      count++;
    }
  }
  return count;
}

// 辅助：提取 replacement 中的捕获变量最大索引
function getReferencedGroups(replacementStr) {
  const matches = replacementStr.match(/\$(\d+)/g) || [];
  const indices = matches.map(m => parseInt(m.slice(1), 10));
  return {
    indices,
    max: indices.length > 0 ? Math.max(...indices) : 0
  };
}

// 1. 加载并校验 exact 词典 (源文件显式排序，保障跨平台确定性构建 Deterministic Build)
const exactDict = {};
const exactSources = [
  ...fs.readdirSync(CORE_DIR).map(f => path.join(CORE_DIR, f)),
  ...fs.readdirSync(CTX_DIR).map(f => path.join(CTX_DIR, f))
].filter(f => f.endsWith('.json')).sort((a, b) => a.localeCompare(b));

console.log(`📂 exact 辞書ソースファイルを検出: ${exactSources.length} 件`);
for (const file of exactSources) {
  const relativeName = path.relative(SRC_DIR, file);
  const content = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [key, value] of Object.entries(content)) {
    // ゲート A: 重複 Key チェック
    if (exactDict.hasOwnProperty(key)) {
      logError(`重複定義された完全一致エントリ "${key}" (ファイル: ${relativeName})`);
    }

    // ゲート B: ASCII Key ゲート (日本語文字を含む Key の混入を禁止)
    if (/[\u3040-\u30ff\u4e00-\u9fa5]/.test(key)) {
      logError(`exact 辞書に日本語文字を含む Key を登録することは禁止されています: "${key}" (ファイル: ${relativeName})`);
    }

    // ゲート C: 空値チェック
    if (!value || typeof value !== 'string' || value.trim() === '') {
      logError(`エントリ "${key}" の翻訳値が空です (ファイル: ${relativeName})`);
    }

    exactDict[key] = value;
  }
}

// 2. 加载并校验 patterns 规则 (源文件显式排序，保障跨平台确定性构建 Deterministic Build)
const allPatterns = [];
const ruleSources = fs.readdirSync(RULES_DIR)
  .filter(f => f.endsWith('.json'))
  .sort((a, b) => a.localeCompare(b))
  .map(f => path.join(RULES_DIR, f));
console.log(`📂 rules ソースファイルを検出: ${ruleSources.length} 件`);

for (const file of ruleSources) {
  const relativeName = path.relative(SRC_DIR, file);
  const patternsList = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(patternsList)) {
    logError(`ルールファイル ${relativeName} は配列構造である必要があります！`);
    continue;
  }

  for (let i = 0; i < patternsList.length; i++) {
    const item = patternsList[i];
    const loc = `${relativeName}[${i}]`;

    if (!item.regex || typeof item.regex !== 'string') {
      logError(`${loc}: regex フィールドが不足しているか文字列ではありません`);
      continue;
    }
    if (typeof item.replacement !== 'string') {
      logError(`${loc}: replacement フィールドが不足しているか文字列ではありません`);
      continue;
    }

    // ゲート D: 構文コンパイルテスト
    try {
      new RegExp(item.regex);
    } catch (err) {
      logError(`${loc}: 正規表現の構文が無効です: /${item.regex}/ - ${err.message}`);
      continue;
    }

    // ゲート E: 二重エスケープのブロック (\\\\s, \\\\b, \\\\d 等)
    if (item.regex.includes('\\\\s') || item.regex.includes('\\\\b') || item.regex.includes('\\\\d') || item.regex.includes('\\\\w')) {
      logError(`${loc}: 無効な二重エスケープが検出されました: "${item.regex}"`);
    }

    // ゲート F: キャプチャグループ整合性チェック
    const captureCount = countCaptureGroups(item.regex);
    const referenced = getReferencedGroups(item.replacement);

    // 範囲外参照
    if (referenced.max > captureCount) {
      logError(`${loc}: replacement で $${referenced.max} を参照していますが、regex には ${captureCount} 個しかキャプチャグループがありません！`);
    }

    // 未使用キャプチャグループ警告
    if (captureCount > 0 && referenced.indices.length === 0 && !item.allowDiscard) {
      logError(`${loc}: regex に ${captureCount} 個のキャプチャグループがありますが、replacement で $ 変数が参照されていません！意図的に破棄する場合は allowDiscard: true を指定してください`);
    }

    allPatterns.push(item);
  }
}

console.log(`\n📊 集計サマリー:`);
console.log(`  - 完全一致エントリ (exact): ${Object.keys(exactDict).length} 件`);
console.log(`  - パターンルール (patterns): ${allPatterns.length} 件`);

if (errorCount > 0) {
  console.error(`\n🚨 ビルド失敗: 合計 ${errorCount} 件のエラーが検出されたため生成を中断しました。`);
  process.exit(1);
}

// 3. 単一バンドル成果物の出力
const bundleData = {
  version: require('../package.json').version,
  buildTime: new Date().toISOString(),
  exact: exactDict,
  patterns: allPatterns
};

if (!fs.existsSync(DIST_DIR)) {
  fs.mkdirSync(DIST_DIR, { recursive: true });
}

fs.writeFileSync(BUNDLE_PATH, JSON.stringify(bundleData, null, 2) + '\n', 'utf8');
console.log(`✅ ビルド済みバンドルを出力しました: ${path.relative(PROJECT_ROOT, BUNDLE_PATH)}`);

// 4. 後方互換ベースライン dict/ja.json の同期更新
const compatData = {
  exact: exactDict,
  patterns: allPatterns
};
fs.writeFileSync(COMPAT_DICT_PATH, JSON.stringify(compatData, null, 2) + '\n', 'utf8');
console.log(`✅ 互換辞書ファイルを更新しました: ${path.relative(PROJECT_ROOT, COMPAT_DICT_PATH)}`);

console.log('\n🎉 [辞書ビルドパイプライン] すべての品質チェックを通過し、正常に完了しました！\n');
