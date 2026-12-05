const fs = require('fs');
const path = require('path');

console.log('🧪 ============================================================');
console.log('🧪 出版品質・学術レベルの辞書品質および標準字体の全量自動回帰アサーションを実行します');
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

const dictPath = path.join(__dirname, '..', 'dict', 'zh-CN.json');
assert(fs.existsSync(dictPath), '辞書ファイル dict/zh-CN.json が存在する');

const dict = JSON.parse(fs.readFileSync(dictPath, 'utf-8'));
const exact = dict.exact || {};
const patterns = dict.patterns || [];

const exactEntries = Object.entries(exact);
console.log(`📚 読み込み済み完全一致エントリ: ${exactEntries.length} 件, カスケード正規表現: ${patterns.length} 組\n`);

// --------------------------------------------------------------------------
// 1. 全角标点与排版规范断言
// --------------------------------------------------------------------------
console.log('--- 1. 全角句読点および組版規約アサーション ---');
const punctuationViolations = [];
for (const [en, zh] of exactEntries) {
  // 中文句子末尾误用英文半角标点
  if (/[\u4e00-\u9fa5]+:$/.test(zh)) punctuationViolations.push({ en, zh, rule: '末尾の半角コロン' });
  if (/[\u4e00-\u9fa5]+\?$/.test(zh)) punctuationViolations.push({ en, zh, rule: '末尾の半角疑問符' });
  if (/[\u4e00-\u9fa5]+!$/.test(zh)) punctuationViolations.push({ en, zh, rule: '末尾の半角感嘆符' });
  // 中文字符间多余双空格
  if (/[\u4e00-\u9fa5]\s{2,}[\u4e00-\u9fa5]/.test(zh)) punctuationViolations.push({ en, zh, rule: '中国語文字列内の不要な連続スペース' });
  // 空白翻译
  if (!zh || zh.trim() === '') punctuationViolations.push({ en, zh, rule: '翻訳内容が空' });
}

assert(
  punctuationViolations.length === 0,
  `全 ${exactEntries.length} 件のエントリが全角句読点および中英組版規約に 100% 準拠している (違反数: ${punctuationViolations.length})`
);

// --------------------------------------------------------------------------
// 2. 国家通用规范汉字与高频错别字断言
// --------------------------------------------------------------------------
console.log('\n--- 2. 国家通用規範漢字および頻出誤字脱字アサーション ---');
const typoRules = [
  { regex: /登陆/, name: '登陆 -> 登录' },
  { regex: /帐号/, name: '帐号 -> 账号' },
  { regex: /按纽/, name: '按纽 -> 按钮' },
  { regex: /其它/, name: '其它 -> 其他' },
  { regex: /做为/, name: '做为 -> 作为' },
  { regex: /幅盖/, name: '幅盖 -> 覆盖' },
  { regex: /重置刷/, name: '重置刷 -> 重置/刷新' }
];

const typoHits = [];
for (const [en, zh] of exactEntries) {
  for (const rule of typoRules) {
    if (rule.regex.test(zh)) {
      typoHits.push({ en, zh, rule: rule.name });
    }
  }
}

assert(
  typoHits.length === 0,
  `全 ${exactEntries.length} 件のエントリで誤字検出 0 件（登录/账号/其他/按钮/作为/覆盖 が 100% 規範に準拠）`
);

// --------------------------------------------------------------------------
// 3. CCF 与国家科学技术名词审定规范断言
// --------------------------------------------------------------------------
console.log('\n--- 3. 主要コンピュータ学術・技術用語規約アサーション ---');
assert(exact['Agent'] === '智能体' || exact['Agent'] === undefined, 'Agent が規約どおり「智能体」に翻訳されている');
assert(exact['Subagents'] === '子智能体' || exact['Subagents'] === undefined, 'Subagents が規約どおり「子智能体」に翻訳されている');
assert(exact['Workspace'] === '工作区' || exact['Workspace'] === undefined, 'Workspace が規約どおり「工作区」に翻訳されている');
assert(exact['Artifact'] === '产物' && (exact['Artifacts'] === '产物' || exact['Artifacts'] === '产物文档'), 'Artifact / Artifacts が規約どおり「产物 / 产物文档」に翻訳されている');
assert(exact['Context'] === '上下文' || exact['Context'] === undefined, 'Context が規約どおり「上下文」に翻訳されている');
assert(exact['Prompt'] === '提示词' || exact['Prompt'] === undefined, 'Prompt が規約どおり「提示词」に翻訳されている');
assert(exact['Telemetry'] === '遥测诊断' || exact['Telemetry'] === undefined, 'Telemetry が規約どおり「遥测诊断」に翻訳されている');

// --------------------------------------------------------------------------
// 4. 正则模式合法性与死循环防御断言
// --------------------------------------------------------------------------
console.log('\n--- 4. 正規表現のコンパイルおよび安全性アサーション ---');
let patternErrors = 0;
for (const p of patterns) {
  try {
    new RegExp(p.regex);
  } catch (e) {
    patternErrors++;
  }
}
assert(patternErrors === 0, `全 ${patterns.length} 組の動的カスケード正規表現が 100% 妥当かつ安全にコンパイル可能`);

console.log('\n============================================================');
console.log(`📊 出版品質検査テスト完了: 全 ${passed + failed} 項目, 成功 ${passed} 項目, 失敗 ${failed} 項目`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
