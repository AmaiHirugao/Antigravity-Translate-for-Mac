const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const dictContent = fs.readFileSync(path.join(__dirname, '..', 'dict', 'zh-CN.json'), 'utf-8');
const runtimeContent = fs.readFileSync(path.join(__dirname, '..', 'core', 'i18n-runtime.js'), 'utf-8');

console.log('🧪 ============================================================');
console.log('🧪 Antigravity 日本語化コアエンジン 自動セルフチェック・検証テストスイートの実行を開始します');
console.log('🧪 ============================================================\n');

const mockHtml = `
<!DOCTYPE html>
<html>
<head><title>Antigravity - AI Coding Assistant</title></head>
<body>
  <!-- Sidebar -->
  <div class="sidebar">
    <button class="new-chat-btn">+ New Chat</button>
    <div class="nav-item">Conversation History</div>
    <div class="nav-item">Scheduled Tasks</div>
    <div class="nav-item">Projects</div>
    <div class="nav-item">CLI Project</div>
    <div class="nav-item">Install IDE</div>
  </div>

  <!-- Settings Dialog - Account Tab -->
  <div class="settings-modal" id="account-tab">
    <h2>Account</h2>
    <p class="subtitle">
      Manage your plan, credentials, and general preferences.
    </p>

    <div class="card">
      <label>Enable Telemetry</label>
      <div class="desc">
        When toggled on, Antigravity collects usage data to help Google enhance performance and features.
      </div>
    </div>

    <div class="card">
      <label>Marketing Emails</label>
      <div class="desc">
        Receive product updates, tips, and promotions from Google Antigravity via email.
      </div>
    </div>

    <div class="card plan-card">
      <div class="plan-title">Your Plan: Google AI Pro</div>
      <div class="plan-desc">You can upgrade to a Google AI Ultra plan to receive higher rate limits.</div>
      <button class="upgrade-btn">Upgrade</button>
    </div>

    <div class="card auth-card">
      <div class="email-label">Email</div>
      <button class="signout-btn">Sign Out</button>
    </div>

    <div class="footer-terms">
      By using this app, you agree to its <a href="#">Terms of Service</a>
    </div>
  </div>

  <!-- Settings Dialog - General Tab -->
  <div class="settings-modal" id="general-tab">
    <h2>General</h2>
    <p>Configure agent execution, queued message delivery, and permissions.</p>

    <div class="section">
      <h3>Execution</h3>
      <div class="item-title">Queued Messages</div>
      <div class="item-desc">Configure when follow-up messages are sent.</div>
      <button>Queue</button>
      <button>Send Immediately</button>
    </div>

    <div class="section">
      <h3>Agent Settings</h3>
      <div class="item-title">Security Preset</div>
      <div class="item-desc">
        Choose a predefined security preset for the agent. This controls terminal auto-execution policy, and file access policy.
      </div>
      <a>Learn more about Default</a>
    </div>

    <div class="section">
      <h3>Agent Behavior</h3>
      <div class="item-title">Artifact Review Policy</div>
      <div class="item-desc">
        Specifies Agent's behavior when asking for review on artifacts, which are documents it creates to enable a richer conversation experience.
      </div>
      <div>Always Proceed</div>
    </div>

    <div class="section">
      <h3>File Permissions</h3>
      <div class="item-title">File Access Rules</div>
      <div class="item-desc">Configure allowed and denied paths for file reads and writes.</div>
      <button>Open</button>
    </div>

    <div class="section">
      <h3>Terminal & Tooling Permissions</h3>
      <div class="item-title">Terminal Commands</div>
      <div class="item-desc">Configure allowed terminal commands.</div>
      <div class="item-title">Commands Outside Sandbox</div>
    </div>
  </div>

  <!-- Protected Code Area (MUST NOT BE TRANSLATED) -->
  <div class="monaco-editor">
    <div class="view-lines">
      <code>const isPending = false; // Queue and Send Immediately</code>
    </div>
  </div>
</body>
</html>
`;

// Create JSDOM with script execution enabled
const dom = new JSDOM(mockHtml, {
  runScripts: 'dangerously',
  pretendToBeVisual: true
});
const win = dom.window;

// Setup globals on window
win.__AGY_I18N_DATA__ = JSON.parse(dictContent);

// Execute bundled preload script directly on window
const bundledScript = `
window.__AGY_I18N_DATA__ = ${dictContent};
${runtimeContent}
if (window.__AGY_RUN_FULL_SCAN__) {
  window.__AGY_RUN_FULL_SCAN__();
}
`;

win.eval(bundledScript);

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

console.log('--- 1. サイドバーの翻訳を検証 ---');
assert(win.document.querySelector('.sidebar .new-chat-btn').textContent.includes('新建对话'), 'サイドバーボタン "+ New Chat" -> "+ 新建对话"');
assert(win.document.querySelector('.sidebar').textContent.includes('历史会话'), 'サイドバー "Conversation History" -> "历史会话"');
assert(win.document.querySelector('.sidebar').textContent.includes('定时任务'), 'サイドバー "Scheduled Tasks" -> "定时任务"');
assert(win.document.querySelector('.sidebar').textContent.includes('项目列表'), 'サイドバー "Projects" -> "项目列表"');
assert(win.document.querySelector('.sidebar').textContent.includes('安装 IDE'), 'サイドバー "Install IDE" -> "安装 IDE"');

console.log('\n--- 2. アカウントパネル (Account Tab) の全項目翻訳を検証 ---');
const accountTab = win.document.getElementById('account-tab');
assert(accountTab.querySelector('h2').textContent === '账户', 'タイトル "Account" -> "账户"');
assert(accountTab.querySelector('.subtitle').textContent.includes('管理您的套餐方案、凭据及通用偏好。'), 'サブタイトルの段落が正しく翻訳されていること');
assert(accountTab.querySelector('.card label').textContent.includes('启用遥测诊断'), '"Enable Telemetry" -> "启用遥测诊断"');
assert(accountTab.textContent.includes('开启后，Antigravity 将收集使用数据以帮助 Google 提升性能与产品功能。'), 'テレメトリの長文説明が正しく翻訳されていること');
assert(accountTab.textContent.includes('营销与产品动态邮件'), '"Marketing Emails" -> "营销与产品动态邮件"');
assert(accountTab.textContent.includes('通过电子邮件接收来自 Google Antigravity 的产品更新、使用技巧与促销信息。'), 'マーケティングメールの長文説明が正しく翻訳されていること');
assert(accountTab.querySelector('.plan-title').textContent.includes('当前方案：Google AI Pro 专业版') || accountTab.querySelector('.plan-title').textContent.includes('当前方案') || accountTab.querySelector('.plan-title').textContent.includes('专业版'), '"Your Plan: Google AI Pro" 複合フレーズが正しく翻訳されていること');
assert(accountTab.textContent.includes('您可以升级至 Google AI Ultra 以获取更高的请求配额与速率上限。'), 'アップグレード説明の長文が正しく翻訳されていること');
assert(accountTab.querySelector('.upgrade-btn').textContent === '立即升级', '"Upgrade" ボタン -> "立即升级"');
assert(accountTab.querySelector('.email-label').textContent === '电子邮箱', '"Email" -> "电子邮箱"');
assert(accountTab.querySelector('.signout-btn').textContent === '退出登录', '"Sign Out" ボタン -> "退出登录"');
assert(accountTab.querySelector('.footer-terms a').textContent === '服务条款', 'ネストされたリンク "Terms of Service" -> "服务条款"');
assert(accountTab.querySelector('.footer-terms').textContent.includes('使用此应用即表示您同意其'), '利用規約の案内文が正しく翻訳されていること');

console.log('\n--- 3. 一般パネル (General Tab) の全項目翻訳を検証 ---');
const generalTab = win.document.getElementById('general-tab');
assert(generalTab.querySelector('h2').textContent === '通用', 'タイトル "General" -> "通用"');
assert(generalTab.textContent.includes('配置智能体执行策略、排队消息发送规则及权限。'), '一般設定の全体説明が正しく翻訳されていること');
assert(generalTab.textContent.includes('执行策略'), '"Execution" -> "执行策略"');
assert(generalTab.textContent.includes('排队消息'), '"Queued Messages" -> "排队消息"');
assert(generalTab.textContent.includes('排队等待'), '"Queue" -> "排队等待"');
assert(generalTab.textContent.includes('立即发送'), '"Send Immediately" -> "立即发送"');
assert(generalTab.textContent.includes('安全预设'), '"Security Preset" -> "安全预设"');
assert(generalTab.textContent.includes('为智能体选择预定义的安全预设，用于控制终端自动执行与文件访问策略。'), 'セキュリティプリセットの長文説明が正しく翻訳されていること');
assert(generalTab.textContent.includes('产物审查策略'), '"Artifact Review Policy" -> "产物审查策略"');
assert(generalTab.textContent.includes('指定智能体在创建产物文档时请求用户审查与反馈的行为策略。'), 'レビューポリシーの長文説明が正しく翻訳されていること');
assert(generalTab.textContent.includes('总是直接继续'), '"Always Proceed" -> "总是直接继续"');
assert(generalTab.textContent.includes('文件访问规则'), '"File Access Rules" -> "文件访问规则"');
assert(generalTab.textContent.includes('配置文件读写的允许与禁止路径。'), 'ファイルアクセス規則の長文説明が正しく翻訳されていること');
assert(generalTab.textContent.includes('终端命令权限'), '"Terminal Commands" -> "终端命令权限"');
assert(generalTab.textContent.includes('沙箱外命令执行'), '"Commands Outside Sandbox" -> "沙箱外命令执行"');

console.log('\n--- 4. コード保護機構の検証（コードやターミナルを誤って翻訳しないこと） ---');
const codeContent = win.document.querySelector('.monaco-editor code').textContent;
assert(codeContent === 'const isPending = false; // Queue and Send Immediately', 'Monaco Editor とコード領域の内容が厳密に保護され、誤翻訳されていないこと');

console.log('\n--- 4.1 エージェントステートマシンと MCP ツールの全項目翻訳を検証 ---');
const translate = win.__AGY_TRANSLATE_UNIT__;
assert(translate('Worked for 1s') === '已运行 1 秒', '"Worked for 1s" -> "已运行 1 秒"');
assert(translate('Worked for 12s') === '已运行 12 秒', '"Worked for 12s" -> "已运行 12 秒"');
assert(translate('Worked for 1m') === '已运行 1 分钟', '"Worked for 1m" -> "已运行 1 分钟"');
assert(translate('Worked for 1m 24s') === '已运行 1 分 24 秒', '"Worked for 1m 24s" -> "已运行 1 分 24 秒"');
assert(translate('Stopped after 1s') === '在 1 秒后停止', '"Stopped after 1s" -> "在 1 秒后停止"');
assert(translate('Stopped after 1m 24s') === '在 1 分 24 秒后停止', '"Stopped after 1m 24s" -> "在 1 分 24 秒后停止"');
assert(translate('Message from Deep Investigator (DeepInvestigator)') === '来自 Deep Investigator (DeepInvestigator) 的消息', '"Message from ..." メッセージ折りたたみバーの翻訳成功');
assert(translate('Working...') === '正在运行...', '"Working..." ステータスの翻訳成功');
assert(translate('External tools the agent can call via Model Context Protocol.') === '智能体可通过模型上下文协议 (Model Context Protocol) 调用的外部工具。', 'MCP 権限カード説明の翻訳成功');
assert(translate('Configure MCP Server') === '配置 MCP 服务', 'MCP サーバー設定項目の翻訳成功');
assert(translate('Search MCP servers by name') === '按名称搜索 MCP 服务', 'MCP 検索項目の翻訳成功');
assert(translate('Inherits your Global Permissions when working in this project.') === '在此项目中工作时，继承您的全局权限。', 'プロジェクトセキュリティプリセットツールチップの翻訳成功');
assert(translate('Inherits your Global Permissions 在此项目中工作时。') === '在此项目中工作时，继承您的全局权限。', 'プロジェクトセキュリティプリセットツールチップの中英混在状態の自己修復翻訳成功');
assert(translate('Also includes Global Permissions when working in this project.') === '在此项目中工作时也包含全局权限。', 'プロジェクトローカル権限説明長文の翻訳成功');
assert(translate('Also includes Global Permissions when working in this project. Learn more.') === '在此项目中工作时也包含全局权限。了解更多。', 'プロジェクトローカル権限（詳細リンク含む）長文の翻訳成功');
assert(translate('Resets in 4d 13h') === '4 天 13 小时后重置', 'モデルクォータホバーカード "Resets in 4d 13h" の翻訳成功');
assert(translate('Resets in 2h 35m') === '2 小时 35 分钟后重置', 'モデルクォータホバーカード "Resets in 2h 35m" の翻訳成功');
assert(translate('Resets in 4d') === '4 天后重置', 'モデルクォータ単一単位日数 "Resets in 4d" の翻訳成功');
assert(translate('Resets in 2h') === '2 小时后重置', 'モデルクォータ単一単位時間 "Resets in 2h" の翻訳成功');
assert(translate('Refreshes in 4d 13h') === '4 天 13 小时后重置刷新', 'モデルクォータ "Refreshes in 4d 13h" の翻訳成功');

console.log('\n--- 4.2 v2.15.0 の新機能と未翻訳箇所の翻訳を検証 ---');
assert(translate('Contrast') === '对比度', '"Contrast" -> "对比度"');
assert(translate('Strong') === '高对比度', '"Strong" -> "高对比度"');
assert(translate('+ New') === '+ 新建', '"+ New" -> "+ 新建"');
assert(translate('New') === '新建', '"New" -> "新建"');
assert(translate('Search tasks...') === '搜索任务...', '"Search tasks..." -> "搜索任务..."');
assert(translate('No scheduled tasks configured.') === '尚未配置任何定时任务。', 'スケジュールタスク空状態メッセージの翻訳成功');
assert(translate('New Scheduled Task') === '新建定时任务', '"New Scheduled Task" -> "新建定时任务"');
assert(translate('scheduled task') === '定时任务', '"scheduled task" -> "定时任务"');
assert(translate('s run as Flash.') === '均以 Flash 模型运行。', '"s run as Flash." -> "均以 Flash 模型运行。"');
assert(translate('Enter scheduled task name...') === '输入定时任务名称...', 'スケジュールタスク名プレースホルダーの翻訳成功');
assert(translate('Enter a prompt for the agent to run...') === '输入供智能体执行的提示词...', 'スケジュールタスクプロンプトプレースホルダーの翻訳成功');
assert(translate('All scheduled tasks run as Flash.') === '所有定时任务均以 Flash 模型运行。', '全スケジュールタスク実行説明の翻訳成功');
assert(translate('全部 scheduled tasks run as Flash.') === '所有定时任务均以 Flash 模型运行。', '中英混在状態の自己修復翻訳成功');
assert(translate('Search conversations...') === '搜索会话...', '"Search conversations..." -> "搜索会话..."');
assert(translate('Display') === '显示方式', '"Display" -> "显示方式"');
assert(translate('Project + Worktree') === '项目 + 工作树', '"Project + Worktree" -> "项目 + 工作树"');
assert(translate('Only Unread') === '仅未读', '"Only Unread" -> "仅未读"');
assert(translate('Queue until after the current turn.') === '排队等待，直至当前轮次结束。', '"Queue until after the current turn." -> "排队等待，直至当前轮次结束。"');
assert(translate('Interrupt the agent and send immediately.') === '打断智能体并立即发送。', '"Interrupt the agent and send immediately." -> "打断智能体并立即发送。"');
assert(translate('Copy Conversation Markdown') === '复制会话 Markdown', '会話操作 "Copy Conversation Markdown" の翻訳成功');
assert(translate('Product Skin') === '产品界面风格', '外観設定 "Product Skin" の翻訳成功');
assert(translate('Workspace CL Status') === '工作区 CL 状态', 'レビュー連携 "Workspace CL Status" の翻訳成功');
assert(translate('Create a Plugin with the Agent') === '与智能体一起创建插件', 'プラグインマーケット "Create a Plugin with the Agent" の翻訳成功');

// 验证 React 碎片化模板容器联合自愈 (All , e, s run as Flash.)
const mockFragmentSpan = win.document.createElement('span');
mockFragmentSpan.className = 'text-xs text-muted-foreground';
const node1 = win.document.createTextNode('All ');
const node2 = win.document.createTextNode('scheduled task');
const node3 = win.document.createTextNode('s run as Flash.');
mockFragmentSpan.appendChild(node1);
mockFragmentSpan.appendChild(node2);
mockFragmentSpan.appendChild(node3);
win.document.body.appendChild(mockFragmentSpan);

win.__AGY_TRANSLATE_EL__(mockFragmentSpan);
assert(mockFragmentSpan.textContent === '所有定时任务均以 Flash 模型运行。', 'React 断片化テンプレートコンテナの結合自己修復による全文翻訳成功');
assert(mockFragmentSpan.childNodes.length === 3, '結合自己修復で子ノードツリー構造が安定して維持されること (length: 3)');

// 验证跨内联元素语序重排自愈 ("Also includes", " ", <span>Global Permissions</span>, " ", "when working in this project.")
const mockPermContainer = win.document.createElement('span');
mockPermContainer.appendChild(win.document.createTextNode('Also includes'));
mockPermContainer.appendChild(win.document.createTextNode(' '));
const mockGlobalPermLink = win.document.createElement('span');
mockGlobalPermLink.textContent = 'Global Permissions';
mockPermContainer.appendChild(mockGlobalPermLink);
mockPermContainer.appendChild(win.document.createTextNode(' '));
mockPermContainer.appendChild(win.document.createTextNode('when working in this project.'));
win.document.body.appendChild(mockPermContainer);

win.__AGY_TRANSLATE_EL__(mockPermContainer);
assert(mockPermContainer.textContent.includes('全局权限') && mockPermContainer.textContent.includes('在此项目中工作时') && !mockPermContainer.textContent.includes('when working'), 'インライン要素を跨ぐ元 DOM に沿った翻訳で英語残留を完全に解消');
assert(mockGlobalPermLink.textContent === '全局权限', 'クリック可能なインライン <span>Global Permissions</span> が独立翻訳され DOM 参照も維持されること');
assert(translate('toString') === null && translate('constructor') === null, 'Object.prototype プロトタイプチェーン同名プロパティの衝突防止アサーション成功');




console.log('\n--- 5. Antigravity 公式プラグインスイートの整合性を検証 ---');
const pluginJsonPath = path.join(__dirname, '..', 'plugins', 'chinese-toolkit', 'plugin.json');
assert(fs.existsSync(pluginJsonPath), 'プラグインマニフェスト plugins/chinese-toolkit/plugin.json が存在すること');
const pluginData = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf-8'));
assert(pluginData.name === 'antigravity-chinese-toolkit', 'プラグイン名の規約が antigravity-chinese-toolkit と一致すること');

const rulesPath = path.join(__dirname, '..', 'plugins', 'chinese-toolkit', 'rules', 'chinese-interaction-rules.md');
assert(fs.existsSync(rulesPath), 'プラグインルール rules/chinese-interaction-rules.md が存在し空でないこと');

const skillPath = path.join(__dirname, '..', 'plugins', 'chinese-toolkit', 'skills', 'i18n-diagnostics', 'SKILL.md');
assert(fs.existsSync(skillPath), 'プラグインスキル skills/i18n-diagnostics/SKILL.md が存在すること');
const skillContent = fs.readFileSync(skillPath, 'utf-8');
assert(skillContent.includes('name: i18n-diagnostics'), 'プラグインスキルに有効な YAML frontmatter 定義が含まれていること');

console.log('\n--- 6. クロスプラットフォームパス検出器 (macOS / Linux / Windows) を検証 ---');
const { getCandidateAsarPaths } = require('../cli');

// 1. Windows 候选路径校验
const winPaths = getCandidateAsarPaths('win32', 'C:\\Users\\TestUser');
assert(winPaths.length >= 3, 'Windows に少なくとも 3 組の候補パスが含まれること');
assert(winPaths.some(p => p.includes('AppData') && p.includes('antigravity')), 'Windows に LocalAppData パスが含まれること');
assert(winPaths.some(p => p.includes('Program Files') && p.includes('antigravity')), 'Windows に ProgramFiles パスが含まれること');

// 2. macOS 候选路径校验
const macPaths = getCandidateAsarPaths('darwin', '/Users/TestUser').map(p => p.replace(/\\/g, '/'));
assert(macPaths.length >= 2, 'macOS にシステムレベルとユーザーレベルの 2 組の候補パスが含まれること');
assert(macPaths.includes('/Applications/Antigravity.app/Contents/Resources/app.asar'), 'macOS にグローバル /Applications パスが含まれること');
assert(macPaths.includes('/Users/TestUser/Applications/Antigravity.app/Contents/Resources/app.asar'), 'macOS にユーザーレベル Applications パスが含まれること');

// 3. Linux 候选路径校验
const linuxPaths = getCandidateAsarPaths('linux', '/home/testuser').map(p => p.replace(/\\/g, '/'));
assert(linuxPaths.length >= 4, 'Linux に /opt, /usr/lib, /usr/share, ~/.local の 4 組の候補パスが含まれること');
assert(linuxPaths.includes('/opt/antigravity/resources/app.asar'), 'Linux に /opt パスが含まれること');
assert(linuxPaths.includes('/usr/lib/antigravity/resources/app.asar'), 'Linux に /usr/lib パスが含まれること');
assert(linuxPaths.includes('/usr/share/antigravity/resources/app.asar'), 'Linux に /usr/share パスが含まれること');
assert(linuxPaths.includes('/home/testuser/.local/share/antigravity/resources/app.asar'), 'Linux に ~/.local/share パスが含まれること');

console.log('\n--- 7. v3.2.35 パフォーマンスボトルネック修正とエンジン最適化アサーションを検証 ---');
// 1. 算法极速短路：纯数字与纯符号瞬间退出
assert(translate('123456') === null, '純数字 "123456" が高速ショートサーキットで null を返すこと');
assert(translate('---') === null, '純記号 "---" が高速ショートサーキットで null を返すこと');
assert(translate('###') === null, '純句読点・記号 "###" が高速ショートサーキットで null を返すこと');

// 2. DOM 否定标记断言（未命中节点与属性）
const mockDiv = win.document.createElement('div');
mockDiv.setAttribute('title', 'hash_3f8a92c1_unmatched');
const mockTextNode = win.document.createTextNode('/users/local/path/to/unmatched_file.js');
const mockWhitespaceNode = win.document.createTextNode('   \n  ');
mockDiv.appendChild(mockTextNode);
mockDiv.appendChild(mockWhitespaceNode);
win.document.body.appendChild(mockDiv);

win.__AGY_TRANSLATE_EL__(mockDiv);
assert(mockTextNode._agyOriginal === '/users/local/path/to/unmatched_file.js', '未ヒット TextNode に DOM 否定マーカー _agyOriginal が正しく付与されること');
assert(mockWhitespaceNode._agyOriginal === '   \n  ', '空白のみの TextNode に DOM 否定マーカー _agyOriginal が正しく付与され重複 trim を防ぐこと');
assert(mockDiv['_agyDone_title'] === 'hash_3f8a92c1_unmatched', '未ヒット属性に DOM 否定マーカー _agyDone_title が正しく付与されること');

// 3. Step 5 长度与空格门禁断言
assert(translate('shortword') === null, '空白なしかつ 12 文字未満のテキストがゲートでブロックされ null を返すこと');
assert(translate('a'.repeat(11)) === null, '11 文字の空白なしテキストがゲートでブロックされ null を返すこと');

// 4. 双向 Map 缓存正向与负向记忆化断言
assert(translate('Save') === '保存', '正方向翻訳 "Save" -> "保存"');
const cache = win.__AGY_CACHE__;
assert(cache !== null, '双方向 Map キャッシュが存在し初期化されていること');
assert(cache.has('Save'), '正方向ヒット項目 "Save" が双方向キャッシュに格納されていること');
assert(cache.get('Save') === '保存', '正方向キャッシュ項目の内容が正確であること');
assert(cache.has('shortword'), '負方向未ヒット項目 "shortword" が双方向キャッシュに格納されていること');
assert(cache.get('shortword') === null, '負方向キャッシュ項目の値が null であること');

// 验证缓存容量上限保护机制（10,000 上限与 1,000 项批量淘汰）
const initialCacheSize = cache.size;
for (let i = 0; i < 10005; i++) {
  translate(`cache_test_key_${i}`);
}
assert(cache.size <= 10000, `キャッシュ容量上限超過時にエビクション保護が発動し、現在の容量が ${cache.size} (<= 10000) であること`);

// 5. 悬浮门禁过滤 isFloatingElement 严谨断言
const isFloating = win.__AGY_IS_FLOATING__;
const workbenchEl = win.document.createElement('div');
workbenchEl.id = 'workbench';
assert(!isFloating(workbenchEl), 'isFloatingElement が #workbench を確実に除外すること');

const workbenchClassEl = win.document.createElement('div');
workbenchClassEl.className = 'monaco-workbench';
assert(!isFloating(workbenchClassEl), 'isFloatingElement が .monaco-workbench を確実に除外すること');

const tooltipEl = win.document.createElement('div');
tooltipEl.setAttribute('role', 'tooltip');
assert(isFloating(tooltipEl), 'isFloatingElement が [role="tooltip"] を正確に通過させること');

const portalEl = win.document.createElement('div');
portalEl.setAttribute('data-floating-ui-portal', '');
assert(isFloating(portalEl), 'isFloatingElement が [data-floating-ui-portal] を正確に通過させること');

const monacoHoverEl = win.document.createElement('div');
monacoHoverEl.className = 'monaco-hover fade-in';
assert(isFloating(monacoHoverEl), 'isFloatingElement が .monaco-hover を正確に通過させること');

// 6. 历史会话下线通知横幅（跨内联图标与子元素）DOM 翻译验证
const historyBanner = win.document.createElement('div');
historyBanner.innerHTML =
  '<span class="font-medium text-foreground">This page is going away soon</span>' +
  '<span id="hb-search">Search conversations with <svg aria-label="search"></svg> in the top left.</span>' +
  '<span id="hb-archived">View archived in the sidebar <span class="whitespace-nowrap">(<svg aria-label="filter"></svg> menu)</span>.</span>';
win.document.body.appendChild(historyBanner);
win.__AGY_TRANSLATE_EL__(historyBanner);
assert(historyBanner.children[0].textContent === '此页面即将下线', '履歴セッションバナーのタイトルが「此页面即将下线」に正確に翻訳されること');
assert(historyBanner.querySelector('#hb-search').textContent === '可通过左上角的  图标搜索会话。', '履歴セッションバナーの検索ヒントがインラインアイコンを跨いで正確に翻訳されること');
assert(historyBanner.querySelector('#hb-archived').textContent === '可在侧边栏查看已归档会话 ( 菜单)。', '履歴セッションバナーのアーカイブヒントがインラインアイコンと文末句点を含めて正確に翻訳されること');

// 7. 验证 v2.25.0 与 v1.9.0 新增核心词条与查看器体系
console.log('\n--- 4.10 v2.25.0 と v1.9.0 の新機能翻訳を検証 ---');
assert(translate('Sidebar Updates') === '侧边栏更新', '"Sidebar Updates" -> "侧边栏更新"');
assert(translate('Show or Hide Plugins') === '显示或隐藏插件', '"Show or Hide Plugins" -> "显示或隐藏插件"');
assert(translate('Sidecar View') === 'Sidecar 视图', '"Sidecar View" -> "Sidecar 视图"');
assert(translate('Creating Sidecar') === '正在创建 Sidecar', '"Creating Sidecar" -> "正在创建 Sidecar"');
assert(translate('Auto-assignment not configured') === '未配置自动分配', '"Auto-assignment not configured" -> "未配置自动分配"');
assert(translate('Create Cloud Project') === '创建云端项目', '"Create Cloud Project" -> "创建云端项目"');
assert(translate('License Required') === '需要许可证', '"License Required" -> "需要许可证"');
assert(translate('Manage License') === '管理许可证', '"Manage License" -> "管理许可证"');
assert(translate('View Stacked Diff') === '查看堆叠差异', '"View Stacked Diff" -> "查看堆叠差异"');
assert(translate('Artifact Viewer') === '产物查看器', '"Artifact Viewer" -> "产物查看器"');
assert(translate('Selected model does not support this media type') === '所选模型不支持此媒体类型', 'マルチモーダル非対応通知の翻訳成功');
assert(translate('Accept Focused Change') === '接受当前选中的更改', '"Accept Focused Change" -> "接受当前选中的更改"');
assert(translate('Manage Data Sharing & Telemetry') === '管理数据共享与遥测', '"Manage Data Sharing & Telemetry" -> "管理数据共享与遥测"');
assert(translate('Show system notifications when your action is needed or the agent finishes.') === '当需要您采取操作或智能体完成任务时，显示系统通知。', 'エージェントシステム通知説明の翻訳成功');
assert(translate('Play a sound when your action is needed or the agent finishes.') === '当需要您采取操作或智能体完成任务时，播放提示音。', 'エージェント通知音説明の翻訳成功');

// 8. 验证老宋实测四大关键漏项与 v2.26.0 核心演进断言
console.log('\n--- 4.11 v2.26.0 と実測された 4 大未翻訳項目の翻訳を検証 ---');
assert(translate('No extensions available') === '暂无可用扩展', '"No extensions available" -> "暂无可用扩展"');
assert(translate('Search tabs, files, extensions, subagents, artifacts, tasks...') === '搜索标签页、文件、扩展、子智能体、产物、任务...', 'クイックオープン多機能検索バーのプレースホルダー翻訳成功');
assert(translate('Give Feedback') === '提供反馈', '"Give Feedback" -> "提供反馈"');
assert(translate('Click to respond to the questions.') === '点击以回答问题。', 'アンケート対話カードヒントの翻訳成功');
assert(translate('Cancel Questionnaire and Stop the Agent') === '取消问卷并停止智能体', 'アンケートキャンセルボタンの翻訳成功');
assert(translate('Voice Mode') === '语音模式', '"Voice Mode" -> "语音模式"');
assert(translate('Voice engine address') === '语音引擎地址', '"Voice engine address" -> "语音引擎地址"');
assert(translate('Stage and amend all changes into the current commit') === '暂存并追加合并所有更改至当前提交', 'Git Amend 操作説明の翻訳成功');
assert(translate('New Remote Project') === '新建远程项目', '"New Remote Project" -> "新建远程项目"');
assert(translate('New models have been enabled for you!') === '已为您启用新模型！', '新モデル有効化通知の翻訳成功');

// 验证跨内联元素（含 span 包装或混合态）汉化彻底消灭英文残留
const nestedSpanContainer = win.document.createElement('div');
nestedSpanContainer.innerHTML = '<span>也包含</span> <span>全局权限</span> <span>when working in this project.</span> <a href="#">了解更多。</a>';
win.document.body.appendChild(nestedSpanContainer);
win.__AGY_TRANSLATE_EL__(nestedSpanContainer);
assert(nestedSpanContainer.textContent.includes('全局权限') && nestedSpanContainer.textContent.includes('此项目') && !nestedSpanContainer.textContent.includes('when working in this project'), 'ネストされた span シナリオで元 DOM に沿った翻訳により英語残留を完全に解消');

// 9. 验证 v2.27.0 核心演进断言
console.log('\n--- 4.12 v2.27.0 の新機能と WSL 連携の翻訳を検証 ---');
assert(translate('Setting up WSL:') === '正在准备 WSL 环境：', '"Setting up WSL:" -> "正在准备 WSL 环境："');
assert(translate('Downloading the Antigravity binary…') === '正在下载 Antigravity 二进制组件…', 'WSL バイナリダウンロード状態の翻訳成功');
assert(translate('Update: Mode') === '更新策略', '"Update: Mode" -> "更新策略"');
assert(translate('Language Server process is not running.') === '语言服务器进程未在运行。', '言語サーバー未起動メッセージの翻訳成功');

// 10. 验证老宋实测漏项（配额用量、剩余百分比、5小时限额与未归属项目会话语序自愈）
console.log('\n--- 4.13 実測された 4 大コア未翻訳項目への対応アサーションを検証 ---');
assert(translate('Usage') === '用量', '"Usage" -> "用量"');
assert(translate('97% left') === '剩余 97%', '"97% left" -> "剩余 97%"');
assert(translate('91% left') === '剩余 91%', '"91% left" -> "剩余 91%"');
assert(translate('100% left') === '剩余 100%', '"100% left" -> "剩余 100%"');
assert(translate('5h limit') === '5 小时限额', '"5h limit" -> "5 小时限额"');
assert(translate('12h limit') === '12 小时限额', '"12h limit" -> "12 小时限额"');
assert(translate('Inherits your Global Permissions when working in these conversations.') === '在此类会话中工作时，继承您的全局权限。', 'セッション一覧のグローバル権限継承ドロップダウン説明の翻訳成功');

const convSpanContainer = win.document.createElement('div');
convSpanContainer.innerHTML = '<span>包含</span> <span>全局权限</span> <span>when working in these conversations.</span> <a href="#">了解更多。</a>';
win.document.body.appendChild(convSpanContainer);
win.__AGY_TRANSLATE_EL__(convSpanContainer);
assert(convSpanContainer.textContent.includes('全局权限') && convSpanContainer.textContent.includes('此类会话') && !convSpanContainer.textContent.includes('when working in these conversations'), 'セッション一覧で元 DOM に沿った翻訳により英語残留を解消');

// 真实 React JSX 兄弟 TextNode 拆分场景全量覆盖断言
const projectSplitContainer = win.document.createElement('div');
const pSpan = win.document.createElement('span');
pSpan.textContent = '也包含';
projectSplitContainer.appendChild(pSpan);
projectSplitContainer.appendChild(win.document.createTextNode(' '));
const pA = win.document.createElement('a');
pA.textContent = '全局权限';
projectSplitContainer.appendChild(pA);
projectSplitContainer.appendChild(win.document.createTextNode(' '));
// 场景 1: when working in + this project.
const pTn1 = win.document.createTextNode('when working in ');
projectSplitContainer.appendChild(pTn1);
const pTn2 = win.document.createTextNode('this project.');
projectSplitContainer.appendChild(pTn2);
projectSplitContainer.appendChild(win.document.createTextNode(' '));
const pMore = win.document.createElement('a');
pMore.textContent = '了解更多。';
projectSplitContainer.appendChild(pMore);
win.document.body.appendChild(projectSplitContainer);
win.__AGY_TRANSLATE_EL__(projectSplitContainer);
assert(projectSplitContainer.textContent.includes('全局权限') && projectSplitContainer.textContent.includes('此项目') && !projectSplitContainer.textContent.includes('when working'), 'プロジェクト設定の React 兄弟 TextNode 分割で元 DOM に沿った翻訳により英語残留を完全に解消');

// 场景 2: 现场抓包高精复现——when working + in this project. 拆分与多轮渲染幂等性断言
const liveSplitContainer = win.document.createElement('div');
const liveSpan = win.document.createElement('span');
liveSpan.textContent = '也包含';
liveSplitContainer.appendChild(liveSpan);
liveSplitContainer.appendChild(win.document.createTextNode(' '));
const liveA = win.document.createElement('a');
liveA.textContent = '全局权限';
liveSplitContainer.appendChild(liveA);
liveSplitContainer.appendChild(win.document.createTextNode(' '));
const liveTn1 = win.document.createTextNode('when working ');
liveSplitContainer.appendChild(liveTn1);
const liveTn2 = win.document.createTextNode('in this project.');
liveSplitContainer.appendChild(liveTn2);
liveSplitContainer.appendChild(win.document.createTextNode(' '));
const liveMore = win.document.createElement('a');
liveMore.textContent = '了解更多。';
liveSplitContainer.appendChild(liveMore);
win.document.body.appendChild(liveSplitContainer);
// 连续执行三轮重排，确保幂等不退化
for (let r = 0; r < 3; r++) {
  win.__AGY_TRANSLATE_EL__(liveSplitContainer);
}
assert(liveSplitContainer.textContent.includes('全局权限') && !liveSplitContainer.textContent.includes('when working') && !/\bin\b/i.test(liveSplitContainer.textContent), '実環境キャプチャの分割形態で元 DOM に沿った翻訳により残存する "in" を解消し複数回レンダリングでも冪等性を維持');

const convSplitContainer = win.document.createElement('div');
const cSpan = win.document.createElement('span');
cSpan.textContent = '也包含';
convSplitContainer.appendChild(cSpan);
convSplitContainer.appendChild(win.document.createTextNode(' '));
const cA = win.document.createElement('a');
cA.textContent = '全局权限';
convSplitContainer.appendChild(cA);
convSplitContainer.appendChild(win.document.createTextNode(' '));
const cTn1 = win.document.createTextNode('when working ');
convSplitContainer.appendChild(cTn1);
const cTn2 = win.document.createTextNode('in these conversations.');
convSplitContainer.appendChild(cTn2);
convSplitContainer.appendChild(win.document.createTextNode(' '));
const cMore = win.document.createElement('a');
cMore.textContent = '了解更多。';
convSplitContainer.appendChild(cMore);
win.document.body.appendChild(convSplitContainer);
for (let r = 0; r < 3; r++) {
  win.__AGY_TRANSLATE_EL__(convSplitContainer);
}
assert(convSplitContainer.textContent.includes('全局权限') && !convSplitContainer.textContent.includes('when working') && !/\bin\b/i.test(convSplitContainer.textContent), 'セッション一覧の React 兄弟 TextNode 分割で元 DOM に沿った翻訳により英語残留を解消');

// 11. 验证 v2.28.0 Script Jail 安全沙箱与连接隔离断言
console.log('\n--- 4.14 v2.28.0 Script Jail セキュリティサンドボックスと接続分離の翻訳を検証 ---');
assert(translate('Script aborted by host') === '脚本已被宿主中止', 'サンドボックス中止メッセージの翻訳成功');
assert(translate('Script execution failed') === '脚本执行失败', 'サンドボックス実行失敗メッセージの翻訳成功');
assert(translate('Worker execution failed') === 'Worker 执行失败', 'Worker 異常メッセージの翻訳成功');
assert(translate('Script execution has already finished') === '脚本执行已完成', 'サンドボックス終了済みメッセージの翻訳成功');
assert(translate('Script return value is not JSON-serializable') === '脚本返回值无法被 JSON 序列化', 'シリアライズエラーメッセージの翻訳成功');
assert(translate('Script jail WebContents was destroyed') === '脚本沙箱 WebContents 已销毁', 'サンドボックスコンテナ破棄メッセージの翻訳成功');
assert(translate('Unauthorized script-jail sender: subframe cannot invoke script jail') === '未授权的脚本沙箱发送方：子框架无法调用脚本沙箱', 'サブフレーム権限ブロックメッセージの翻訳成功');

// 12. 验证老宋实测五大新漏项（工作树检出/此电脑/后台命令/搜索栏占位符/内置浏览器设置）
console.log('\n--- 4.15 実測された 5 大新規未翻訳項目への特別対応アサーションを検証 ---');
assert(translate('Local Checkout') === '本地检出', '"Local Checkout" -> "本地检出"');
assert(translate('This Computer') === '此电脑', '"This Computer" -> "此电脑"');
assert(translate('Background Commands') === '后台命令', '"Background Commands" -> "后台命令"');
assert(translate('Background Commands 44 >') === '后台命令 44 >', '"Background Commands 44 >" 正規表現翻訳成功');
assert(translate('Background Commands 44') === '后台命令 44', '"Background Commands 44" 正規表現翻訳成功');
assert(translate('Search tabs, files, extensions, subagents, artifacts, commands...') === '搜索标签页、文件、扩展、子智能体、产物、命令...', 'Aux Pane 検索ボックス完全プレースホルダーの翻訳成功');
assert(translate('Search tabs, files, extensions, subagents, artifacts, commands') === '搜索标签页、文件、扩展、子智能体、产物、命令', '検索ボックス省略記号なしプレースホルダーの翻訳成功');
assert(translate('Built-In Browser') === '内置浏览器', '"Built-In Browser" -> "内置浏览器"');
assert(translate('Configure link opening and built-in browser preferences.') === '配置链接打开方式与内置浏览器偏好设置。', '内蔵ブラウザ設定説明の翻訳成功');
assert(translate('Open Links In') === '链接打开方式', '"Open Links In" -> "链接打开方式"');
assert(translate('Choose where links open by default when clicked.') === '选择点击链接时的默认打开方式。', 'リンクの開き方説明の翻訳成功');
assert(translate('External Browser') === '外部浏览器', '"External Browser" -> "外部浏览器"');

// DOM 属性占位符测试
const searchInput = win.document.createElement('input');
searchInput.setAttribute('placeholder', 'Search tabs, files, extensions, subagents, artifacts, commands...');
win.document.body.appendChild(searchInput);
win.__AGY_TRANSLATE_EL__(searchInput);
assert(searchInput.getAttribute('placeholder') === '搜索标签页、文件、扩展、子智能体、产物、命令...', 'input placeholder 属性ノードの動的翻訳成功');

// 13. 验证老宋实测快捷键、会话轮次大纲导航轨与时间轴悬浮卡片断言
console.log('\n--- 4.16 ショートカットキーとセッションアウトライン・タイムラインナビゲーションの翻訳を検証 ---');
assert(translate('Search shortcuts...') === '搜索快捷键...', '"Search shortcuts..." -> "搜索快捷键..."');
assert(translate('New Tab') === '新建标签页', '"New Tab" -> "新建标签页"');
assert(translate('Reopen Closed Tab') === '重新打开关闭的标签页', '"Reopen Closed Tab" -> "重新打开关闭的标签页"');
assert(translate('Move Conversation Up') === '上移会话', '"Move Conversation Up" -> "上移会话"');
assert(translate('Move Conversation Down') === '下移会话', '"Move Conversation Down" -> "下移会话"');
assert(translate('7 turns') === '7 个轮次', '"7 turns" -> "7 个轮次"');
assert(translate('1 turn') === '1 个轮次', '"1 turn" -> "1 个轮次"');
assert(translate('Turn 4') === '第 4 轮', '"Turn 4" -> "第 4 轮"');
assert(translate('Turn 12') === '第 12 轮', '"Turn 12" -> "第 12 轮"');
assert(translate('39 of 41') === '第 39 轮（共 41 轮）', '"39 of 41" -> "第 39 轮（共 41 轮）"');
assert(translate('(2 image attachments)') === '(2 个图片附件)', '"(2 image attachments)" -> "(2 个图片附件)"');
assert(translate('(1 image attachment)') === '(1 个图片附件)', '"(1 image attachment)" -> "(1 个图片附件)"');
assert(translate('when working in this project.') === '在此项目中工作时。', 'プロジェクト専用説明が単独で出現した場合のフォールバック翻訳');

// 14. 验证极端跨层级多节点汉化断言
const multiLayerContainer = win.document.createElement('div');
multiLayerContainer.innerHTML = '<div><span>包含</span></div><div><a href="#">全局权限</a></div><div>when working in these conversations. <a href="#">了解更多。</a></div>';
win.document.body.appendChild(multiLayerContainer);
win.__AGY_TRANSLATE_EL__(multiLayerContainer);
assert(multiLayerContainer.textContent.includes('全局权限') && multiLayerContainer.textContent.includes('此类会话') && !multiLayerContainer.textContent.includes('when working in these conversations'), '極端な階層跨ぎ複数ノードで元 DOM に沿った翻訳により英語残留を完全に解消');

// 15. 验证 2.28.2 历史会话下线、跨会话搜索与侧边栏归档引导气泡
console.log('\n--- 4.17 v2.28.2 セッション横断検索とサイドバーアーカイブ案内ポップオーバーの翻訳を検証 ---');
assert(translate('Search Across Conversations') === '跨会话搜索', '"Search Across Conversations" -> "跨会话搜索"');
assert(translate('View archived in the sidebar (▾ menu).') === '可在侧边栏查看已归档会话（▾ 菜单）。', 'サイドバーアーカイブヒント（三角記号付き）の翻訳成功');
assert(translate('View archived in the sidebar (▾ menu)') === '可在侧边栏查看已归档会话（▾ 菜单）', 'サイドバーアーカイブヒント（句点なし）の翻訳成功');
assert(translate('View archived in the sidebar (▼ menu).') === '可在侧边栏查看已归档会话（▼ 菜单）。', 'サイドバーアーカイブヒント（黒三角記号付き）の翻訳成功');
assert(translate('Archived conversations') === '已归档会话', '"Archived conversations" -> "已归档会话"');
assert(translate('View archived') === '查看已归档', '"View archived" -> "查看已归档"');
assert(translate('Show archived') === '显示已归档', '"Show archived" -> "显示已归档"');
assert(translate('Hide archived') === '隐藏已归档', '"Hide archived" -> "隐藏已归档"');

const popoverEl = win.document.createElement('div');
popoverEl.innerHTML = '<h3>Search Across Conversations</h3>' +
  '<div>Search conversations with <svg aria-label="search"></svg> in the top left.</div>' +
  '<div>View archived in the sidebar (▾ menu).</div>' +
  '<button>Close</button>';
win.document.body.appendChild(popoverEl);
win.__AGY_TRANSLATE_EL__(popoverEl);
assert(popoverEl.querySelector('h3').textContent === '跨会话搜索', '案内ポップオーバータイトルの翻訳成功');
assert(popoverEl.querySelectorAll('div')[0].textContent.includes('可通过左上角') && popoverEl.querySelectorAll('div')[0].textContent.includes('图标搜索会话。'), '案内ポップオーバー検索ヒント行の翻訳成功');
assert(popoverEl.querySelectorAll('div')[1].textContent === '可在侧边栏查看已归档会话（▾ 菜单）。', '案内ポップオーバーサイドバーアーカイブヒント行の翻訳成功');
assert(popoverEl.querySelector('button').textContent === '关闭', '案内ポップオーバー閉じるボタンの翻訳成功');

console.log('\n============================================================');
console.log(`📊 テスト完了: 全 ${passed + failed} 件のアサーション中, 成功 ${passed} 件, 失敗 ${failed} 件`);
console.log('============================================================\n');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
