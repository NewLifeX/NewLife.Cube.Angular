/**
 * README 界面截图采集脚本（Angular 皮肤）
 *
 * 用法（专属端口示例 5201）：
 *   1. 构建前端：cd NewLife.Cube.Angular/web && pnpm install && pnpm build
 *   2. 构建宿主：dotnet build 魔方Angular.slnx -c Release
 *   3. 启动示例站：Bin/UserCenter/UserCenter.exe --urls http://localhost:5201
 *   4. cd E2ETest && pnpm install && pnpm exec playwright install chromium
 *   5. $env:SHOT_LANGS='zh-CN,en-US'; $env:E2E_BASE_URL='http://localhost:5201'; node screenshots/capture.mjs
 *
 * 产物：Doc/screenshots/{zh-CN,en-US}/*.png（桌面 1728×900，移动 390×844）
 * 中英文均由同一真实宿主按对应语言采集，不再复制中文图充当英文图。
 * 演示数据通过 /api/Admin/User 写入（demo_ 前缀 + 独立 Demo 角色），截图后清理。
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:7126';
const REQUESTED_LANGS = (process.env.SHOT_LANGS || 'zh-CN,en-US')
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const SHOT_LANGS = [...new Set(REQUESTED_LANGS)];
for (const lang of SHOT_LANGS) {
  if (lang !== 'zh-CN' && lang !== 'en-US') throw new Error(`不支持的截图语言：${lang}`);
}
if (!SHOT_LANGS.length) throw new Error('SHOT_LANGS 至少需要指定 zh-CN 或 en-US');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const OUT_ROOT = path.join(REPO_ROOT, 'Doc', 'screenshots');
const DESKTOP = { width: 1728, height: 900 };
const MOBILE = { width: 390, height: 844 };
const ADMIN = { username: 'admin', password: 'admin' };
const DEMO_ROLE = 'Demo';

const SEED_USERS = [
  { Name: 'demo_zhangming', DisplayName: '张明', Sex: 1, Age: 28, Mobile: '13800000001', Enable: true },
  { Name: 'demo_lijing', DisplayName: '李静', Sex: 2, Age: 32, Mobile: '13800000002', Enable: true },
  { Name: 'demo_wanghao', DisplayName: '王浩', Sex: 1, Age: 35, Mobile: '13800000003', Enable: true },
  { Name: 'demo_zhaoxue', DisplayName: '赵雪', Sex: 2, Age: 26, Mobile: '13800000004', Enable: true },
  { Name: 'demo_chenchen', DisplayName: '陈晨', Sex: 1, Age: 30, Mobile: '13800000005', Enable: true },
  { Name: 'demo_zhouyue', DisplayName: '周悦', Sex: 2, Age: 24, Mobile: '13800000006', Enable: true },
];

/** 列表隐藏次要列，使截图在一屏内展示完整表格 */
const COLUMN_PREFS = {
  hidden: ['Id', 'AvatarImage', 'Mail', 'AreaName', 'RoleNames', 'DepartmentName', 'Logins', 'LastLogin', 'OnlineTime'],
  order: ['Name', 'DisplayName', 'Sex', 'Mobile', 'RoleName', 'Enable'],
  fixed: {},
};

const AI_ANSWERS = {
  'zh-CN': [
    '## 用户数据概览',
    '',
    '当前列表共 **6** 名用户，平均年龄 29.2 岁，全部处于启用状态。',
    '',
    '| 指标 | 数值 |',
    '| --- | --- |',
    '| 用户总数 | 6 |',
    '| 平均年龄 | 29.2 |',
    '| 启用比例 | 100% |',
    '',
    '> 建议按角色与部门维度继续下钻，定位长期未登录账号。',
  ].join('\n'),
  'en-US': [
    '## User data overview',
    '',
    'The current list has **6** users with an average age of 29.2; all are enabled.',
    '',
    '| Metric | Value |',
    '| --- | --- |',
    '| Users | 6 |',
    '| Average age | 29.2 |',
    '| Enabled | 100% |',
    '',
    '> Filter by role and department next to find accounts that have not signed in for a long time.',
  ].join('\n'),
};

const log = (...args) => console.log('[shots]', ...args);

async function settle(page, ms = 600) {
  await page.waitForLoadState('domcontentloaded', { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(ms);
}

/** 隐藏加载失败的图片，避免截图里出现 alt 文字占位 */
async function hideBrokenImages(page) {
  await page
    .evaluate(() => {
      document.querySelectorAll('img').forEach((img) => {
        if (!img.complete || img.naturalWidth === 0) img.style.visibility = 'hidden';
      });
    })
    .catch(() => {});
}

async function shot(page, dir, name, clip) {
  await hideBrokenImages(page);
  const file = path.join(dir, `${name}.png`);
  await page.screenshot({ path: file, animations: 'disabled', ...(clip ? { clip } : {}) });
  const size = fs.statSync(file).size;
  log(`${path.basename(dir)}/${name}.png ${(size / 1024).toFixed(0)} KB`);
  return { name, file, size };
}

/** 登录页只保留卡片与少量留白 */
async function shotLogin(page, dir) {
  const box = await page.locator('.login-card').boundingBox().catch(() => null);
  if (!box) return shot(page, dir, 'login');
  const pad = 48;
  const viewport = page.viewportSize();
  const clip = {
    x: Math.max(0, Math.round(box.x - pad)),
    y: Math.max(0, Math.round(box.y - pad)),
    width: Math.round(box.width + pad * 2),
    height: Math.round(box.height + pad * 2),
  };
  if (viewport) {
    clip.width = Math.min(clip.width, viewport.width - clip.x);
    clip.height = Math.min(clip.height, viewport.height - clip.y);
  }
  return shot(page, dir, 'login', clip);
}

async function login(page) {
  await page.goto('/login');
  const username = page.locator('input[autocomplete="username"]');
  await username.waitFor({ timeout: 30_000 });
  await settle(page, 700);
  await username.fill(ADMIN.username);
  await page.locator('input[autocomplete="current-password"]').fill(ADMIN.password);
  const form = page.locator('form').filter({ has: page.locator('input[autocomplete="username"]') });
  await form.locator('button').last().click();
  await page.waitForURL('**/home', { timeout: 30_000 });
  await page.locator('.app-header').waitFor({ timeout: 20_000 });
  await page.locator('.ant-message').first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
  await settle(page, 1_000);
}

/** 在列表搜索区按角色筛选；适配最新元数据（旧的 Q 关键字框已不存在） */
async function chooseRoleSearch(page, roleName, lang) {
  const form = page.locator('form.ant-form-inline').first();
  const roleLabel = lang === 'zh-CN' ? '角色' : 'Role';
  const roleItem = form.locator('nz-form-item').filter({ hasText: roleLabel }).first();
  await roleItem.waitFor({ timeout: 20_000 });
  await roleItem.locator('nz-select').click();
  const input = roleItem.locator('input.ant-select-selection-search-input').first();
  await input.fill(roleName);
  const option = page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: roleName }).first();
  await option.waitFor({ timeout: 15_000 });
  await option.click();
  await page.keyboard.press('Escape');
  await form.locator('button[type="submit"]').click();
  await page
    .waitForFunction(
      (expected) => document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length === expected,
      SEED_USERS.length,
      { timeout: 20_000 },
    )
    .catch(() => {});
}

/** API 登录，返回访问令牌 */
async function apiLogin(request) {
  const res = await request.post('/Auth/Login', { data: ADMIN });
  if (!res.ok()) throw new Error(`API 登录失败：${res.status()}`);
  const body = await res.json();
  return body?.data?.access_token ?? body?.data?.accessToken ?? '';
}

/** 通过接口准备一份干净的演示数据，返回截图后要清理的标的主键 */
async function seed(page, token) {
  const headers = { Authorization: `bearer ${token}` };

  const listRes = await page.request.get('/api/Admin/User?pageIndex=0&pageSize=100', { headers });
  if (listRes.ok()) {
    const json = await listRes.json();
    const rows = Array.isArray(json?.data) ? json.data : (json?.data?.rows ?? []);
    for (const row of rows) {
      const name = row?.name ?? row?.Name;
      // 清理历史截图遗留（shot_/demo_ 前缀），避免示例库旧数据进入截图
      if (row?.id != null && (SEED_USERS.some((x) => x.Name === name) || /^(shot|demo)_/.test(name))) {
        await page.request.delete(`/api/Admin/User/${row.id}`, { headers });
      }
    }
  }

  let roleId = 0;
  let createdRole = false;
  const rolesRes = await page.request.get('/api/Admin/Role?pageSize=100', { headers });
  if (rolesRes.ok()) {
    const roles = (await rolesRes.json())?.data ?? [];
    const existing = Array.isArray(roles) ? roles.find((item) => item?.name === DEMO_ROLE) : null;
    if (existing?.id) roleId = existing.id;
  }
  if (!roleId) {
    const roleRes = await page.request.post('/api/Admin/Role', {
      headers,
      data: { name: DEMO_ROLE, type: 2, enable: true },
    });
    if (!roleRes.ok()) throw new Error(`创建截图演示角色失败：${roleRes.status()}`);
    roleId = (await roleRes.json())?.data?.id;
    createdRole = true;
  }

  const ids = [];
  for (const row of SEED_USERS) {
    const res = await page.request.post('/api/Admin/User', { headers, data: { ...row, RoleId: roleId } });
    const json = await res.json().catch(() => null);
    const id = json?.data?.id ?? json?.data?.Id;
    if (id != null) ids.push(id);
  }
  log(`演示数据已写入：${ids.length} 名用户，角色 ${DEMO_ROLE}（${createdRole ? '新建' : '复用'}）`);
  return { ids, roleId, createdRole };
}

/** 截图后按主键清理演示用户与本次新建的 Demo 角色 */
async function cleanup(page, token, state) {
  if (!state) return;
  const headers = { Authorization: `bearer ${token}` };
  for (const id of state.ids) await page.request.delete(`/api/Admin/User/${id}`, { headers }).catch(() => {});
  if (state.createdRole && state.roleId) {
    await page.request.delete(`/api/Admin/Role/${state.roleId}`, { headers }).catch(() => {});
  }
  if (state.ids.length) log(`演示数据已清理：${state.ids.length} 名用户`);
}

/** 打开站点开关：AI 助手 */
async function enableAi(page, token) {
  const headers = { Authorization: `bearer ${token}` };
  const res = await page.request.get('/api/Admin/Cube', { headers });
  if (!res.ok()) return null;
  const json = await res.json();
  const settings = json?.data;
  if (!settings) return null;
  const original = settings.aiSwitch === true;
  if (!original) {
    settings.aiSwitch = true;
    await page.request.put('/api/Admin/Cube', { headers, data: settings });
  }
  return { headers, settings, original };
}

async function restoreAi(page, state) {
  if (!state || state.original) return;
  await page
    .request.put('/api/Admin/Cube', { headers: state.headers, data: { ...state.settings, aiSwitch: false } })
    .catch(() => {});
}

async function mockAi(page, lang) {
  await page.route('**/Ai/AiChat', async (route) => {
    const events = [
      { type: 'tool_call_start', toolCallId: 't1', name: 'query_data' },
      { type: 'tool_call_done', toolCallId: 't1', name: 'query_data', result: '{"count":6}' },
      { type: 'content_delta', content: AI_ANSWERS[lang] },
      { type: 'message_done' },
    ];
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
    });
  });
}

/** 监控曲线每 5 秒追加一个点，等到至少 3 个点再截图 */
async function waitChart(page, minPoints = 3) {
  await page
    .waitForFunction(
      (min) => {
        const points = (document.querySelector('.monitor-chart polyline')?.getAttribute('points') || '').trim().split(/\s+/);
        return points.filter(Boolean).length >= min;
      },
      minPoints,
      { timeout: 40_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(600);
}

/** 新增弹窗填入演示值 */
async function fillDemoForm(page, lang) {
  const modal = page.locator('.ant-modal:visible').first();
  const fields =
    lang === 'zh-CN'
      ? [
          ['请输入名称', '陈小雨'],
          ['请输入密码', 'e2e12345'],
          ['请输入昵称', '陈小雨'],
          ['请输入邮件', 'e2e@example.com'],
          ['请输入手机', '13800138000'],
          ['请输入年龄', '18'],
        ]
      : [
          ['Enter Name', '陈小雨'],
          ['Enter Password', 'e2e12345'],
          ['Enter Nickname', '陈小雨'],
          ['Enter Mail', 'e2e@example.com'],
          ['Enter Mobile', '13800138000'],
          ['Enter Age', '18'],
        ];
  for (const [placeholder, value] of fields) {
    const input = modal.locator(`input[placeholder="${placeholder}"]`).first();
    if (await input.isVisible().catch(() => false)) await input.fill(value);
  }
}

async function captureLanguage(browser, lang, demoRole) {
  const dir = path.join(OUT_ROOT, lang);
  fs.mkdirSync(dir, { recursive: true });
  const locale = lang === 'en-US' ? 'en-US' : 'zh-CN';

  const context = await browser.newContext({
    baseURL: BASE,
    viewport: DESKTOP,
    locale,
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
  });
  await context.addInitScript(
    ([prefs, code]) => {
      try {
        localStorage.setItem('cube.angular.lang', code);
        localStorage.setItem('cube.angular.theme', 'light');
        localStorage.setItem('cube.angular.columns./Admin/User', JSON.stringify(prefs));
      } catch {
        /* 隐私模式忽略 */
      }
    },
    [COLUMN_PREFS, lang],
  );
  const page = await context.newPage();
  const shots = [];

  await page.goto('/login');
  await page.locator('input[autocomplete="username"]').waitFor({ timeout: 30_000 });
  await settle(page, 900);
  shots.push(await shotLogin(page, dir));

  await login(page);
  await waitChart(page);
  shots.push(await shot(page, dir, 'workbench'));

  await page.goto('/Admin/User');
  await page.locator('th').filter({ hasText: lang === 'zh-CN' ? '名称' : 'Name' }).first().waitFor({ timeout: 30_000 });
  await settle(page, 700);
  // 最新元数据已无 Q 关键字搜索框；用独立 Demo 角色筛选演示用户。
  await chooseRoleSearch(page, demoRole, lang);
  await settle(page, 800);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    for (const el of document.querySelectorAll('*')) if (el.scrollTop) el.scrollTop = 0;
  });
  await page.waitForTimeout(300);
  shots.push(await shot(page, dir, 'list'));

  await page
    .locator('.toolbar button')
    .filter({ hasText: lang === 'zh-CN' ? /新增/ : /Add/ })
    .first()
    .click();
  await page.locator('.ant-modal:visible').first().waitFor({ timeout: 10_000 });
  await settle(page, 500);
  await fillDemoForm(page, lang);
  await page.mouse.move(0, 0);
  await settle(page, 500);
  shots.push(await shot(page, dir, 'form'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const discard = page.locator('.ant-modal-confirm').getByRole('button', { name: /放弃|离开|Discard|Leave/ });
  if (await discard.first().isVisible().catch(() => false)) await discard.first().click();
  await page.waitForTimeout(400);

  await page.goto('/profile');
  await page.locator('.profile-card').waitFor({ timeout: 30_000 });
  await page.locator('[data-testid="user-nav"]').waitFor({ timeout: 20_000 });
  await settle(page, 900);
  shots.push(await shot(page, dir, 'user-center'));

  await page.goto('/Admin/User/Detail?Id=1');
  await page.locator('[data-testid="user-detail-content"]').waitFor({ timeout: 30_000 });
  await page.locator('[data-testid="user-nav"]').waitFor({ timeout: 20_000 });
  await settle(page, 800);
  shots.push(await shot(page, dir, 'user-detail'));

  await mockAi(page, lang);
  await page.goto('/home');
  await waitChart(page, 2);
  await page.locator('.ai-fab').waitFor({ timeout: 20_000 });
  await page.locator('.ai-fab').click();
  await page.locator('.ai-panel').waitFor();
  await page
    .getByPlaceholder(lang === 'zh-CN' ? '输入问题，回车发送' : 'Ask a question and press Enter')
    .fill(lang === 'zh-CN' ? '分析当前用户数据' : 'Analyze current user data');
  await page.locator('.ai-panel-footer .ant-btn-primary').click();
  await page.locator('.ai-assistant-msg .ai-md').first().waitFor({ timeout: 15_000 });
  await settle(page, 700);
  shots.push(await shot(page, dir, 'ai-assistant'));
  await page.locator('.ai-panel-header .ai-actions button').last().click();
  await page.waitForTimeout(300);

  await page.locator('[data-testid="theme-switch"]').click();
  await page.mouse.move(0, 0);
  await waitChart(page, 2);
  shots.push(await shot(page, dir, 'dark'));
  await page.locator('[data-testid="theme-switch"]').click();

  await context.close();

  const mobileContext = await browser.newContext({
    baseURL: BASE,
    viewport: MOBILE,
    locale,
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
    isMobile: true,
    hasTouch: true,
  });
  await mobileContext.addInitScript(
    ([code]) => {
      try {
        localStorage.setItem('cube.angular.lang', code);
        localStorage.setItem('cube.angular.theme', 'light');
      } catch {
        /* 隐私模式忽略 */
      }
    },
    [lang],
  );
  const mobilePage = await mobileContext.newPage();
  await login(mobilePage);
  await mobilePage.goto('/profile');
  await mobilePage.locator('[data-testid="user-nav"]').waitFor({ timeout: 20_000 });
  await mobilePage.locator('.profile-card').waitFor({ timeout: 20_000 });
  await settle(mobilePage, 1_000);
  shots.push(await shot(mobilePage, dir, 'mobile'));
  await mobileContext.close();

  return shots;
}

(async () => {
  const browser = await chromium.launch();
  const all = [];
  let aiState = null;
  let seedState = null;
  let setupContext = null;
  let setupPage = null;
  let token = '';
  try {
    setupContext = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
    setupPage = await setupContext.newPage();
    token = await apiLogin(setupPage.request);
    aiState = await enableAi(setupPage, token);
    seedState = await seed(setupPage, token);

    for (const lang of SHOT_LANGS) {
      log(`采集 ${lang} 截图`);
      all.push(...(await captureLanguage(browser, lang, DEMO_ROLE)));
    }
  } finally {
    if (setupPage && seedState) await cleanup(setupPage, token, seedState);
    if (setupPage) await restoreAi(setupPage, aiState);
    if (setupContext) await setupContext.close();
    await browser.close();
  }
  const total = all.reduce((sum, s) => sum + s.size, 0);
  log(`完成：${all.length} 张，合计 ${(total / 1024 / 1024).toFixed(2)} MB`);
})();
