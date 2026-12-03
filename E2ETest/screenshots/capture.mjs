/**
 * README 界面截图采集脚本（Angular 皮肤）
 *
 * 用法：
 *   1. 构建前端：cd NewLife.Cube.Angular/web && pnpm install && pnpm build
 *   2. 构建宿主：dotnet build UserCenter/UserCenter.csproj（前端产物嵌入 DLL）
 *   3. 启动示例站：Bin/UserCenter/UserCenter.exe --urls http://localhost:7126
 *   4. cd E2ETest && pnpm install && pnpm exec playwright install chromium
 *   5. node screenshots/capture.mjs
 *
 * 产物：Doc/screenshots/{zh-CN,en-US}/*.png（桌面 1728×900，移动 390×844）
 * 页面正文仍以内置中文为主，英文目录复用中文截图。
 * 演示数据通过 /api/Admin/User 写入（用户名 shot_ 前缀，截图后按返回主键清理）。
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.E2E_BASE_URL || 'http://localhost:7126';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const OUT_ROOT = path.join(REPO_ROOT, 'Doc', 'screenshots');
const DESKTOP = { width: 1728, height: 900 };
const MOBILE = { width: 390, height: 844 };
const ADMIN = { username: 'admin', password: 'admin' };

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

const AI_ANSWER = [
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
].join('\n');

const log = (...args) => console.log('[shots]', ...args);

async function settle(page, ms = 600) {
  await page.waitForLoadState('networkidle').catch(() => {});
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
  await page.getByPlaceholder('请输入用户名').waitFor({ timeout: 30_000 });
  await settle(page, 700);
  await page.getByPlaceholder('请输入用户名').fill(ADMIN.username);
  await page.getByPlaceholder('请输入密码').fill(ADMIN.password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL('**/home', { timeout: 30_000 });
  await page.locator('.ant-message').first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
  await settle(page, 1_000);
}

/** API 登录，返回访问令牌 */
async function apiLogin(request) {
  const res = await request.post('/Auth/Login', { data: ADMIN });
  if (!res.ok()) throw new Error(`API 登录失败：${res.status()}`);
  const body = await res.json();
  return body?.data?.access_token ?? body?.data?.accessToken ?? '';
}

/** 通过接口准备一份干净的演示数据，返回新建行主键 */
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

  const ids = [];
  for (const row of SEED_USERS) {
    const res = await page.request.post('/api/Admin/User', { headers, data: row });
    const json = await res.json().catch(() => null);
    const id = json?.data?.id ?? json?.data?.Id;
    if (id != null) ids.push(id);
  }
  log(`演示数据已写入：${ids.length} 名用户`);
  return ids;
}

/** 截图后按主键清理演示用户 */
async function cleanup(page, token, ids) {
  const headers = { Authorization: `bearer ${token}` };
  for (const id of ids) await page.request.delete(`/api/Admin/User/${id}`, { headers }).catch(() => {});
  if (ids.length) log(`演示数据已清理：${ids.length} 名用户`);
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
  await page.request
    .put('/api/Admin/Cube', { headers: state.headers, data: { ...state.settings, aiSwitch: false } })
    .catch(() => {});
}

async function mockAi(page) {
  await page.route('**/Ai/AiChat', async (route) => {
    const events = [
      { type: 'tool_call_start', toolCallId: 't1', name: 'query_data' },
      { type: 'tool_call_done', toolCallId: 't1', name: 'query_data', result: '{"count":4}' },
      { type: 'content_delta', content: AI_ANSWER },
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
async function fillDemoForm(page) {
  const modal = page.locator('.ant-modal:visible').first();
  for (const [placeholder, value] of [
    ['请输入名称', '陈小雨'],
    ['请输入密码', 'e2e12345'],
    ['请输入昵称', '陈小雨'],
    ['请输入邮件', 'e2e@example.com'],
    ['请输入手机', '13800138000'],
    ['请输入年龄', '18'],
  ]) {
    const input = modal.locator(`input[placeholder="${placeholder}"]`).first();
    if (await input.isVisible().catch(() => false)) await input.fill(value);
  }
}

async function captureZh(browser, aiState) {
  const dir = path.join(OUT_ROOT, 'zh-CN');
  fs.mkdirSync(dir, { recursive: true });

  const context = await browser.newContext({
    baseURL: BASE,
    viewport: DESKTOP,
    locale: 'zh-CN',
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
  });
  await context.addInitScript(([prefs]) => {
    try {
      localStorage.setItem('cube.angular.theme', 'light');
      localStorage.setItem('cube.angular.columns./Admin/User', JSON.stringify(prefs));
    } catch { /* 隐私模式忽略 */ }
  }, [COLUMN_PREFS]);
  const page = await context.newPage();
  const shots = [];

  await page.goto('/login');
  await page.getByPlaceholder('请输入用户名').waitFor({ timeout: 30_000 });
  await settle(page, 900);
  shots.push(await shotLogin(page, dir));

  await login(page);
  await waitChart(page);
  shots.push(await shot(page, dir, 'workbench'));

  await page.goto('/Admin/User');
  await page.locator('th', { hasText: '名称' }).waitFor({ timeout: 30_000 });
  await settle(page, 800);
  // 关键字过滤出演示用户，避免示例库中的其它测试账号进入截图
  await page.getByPlaceholder('请输入关键字').fill('demo');
  await page.getByRole('button', { name: /搜\s*索/ }).click();
  await page
    .waitForFunction(() => document.querySelectorAll('.ant-table-tbody tr.ant-table-row').length >= 6, null, { timeout: 20_000 })
    .catch(() => {});
  await settle(page, 900);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    for (const el of document.querySelectorAll('*')) if (el.scrollTop) el.scrollTop = 0;
  });
  await page.waitForTimeout(300);
  shots.push(await shot(page, dir, 'list'));

  await page.getByRole('button', { name: /新增/ }).click();
  await page.locator('.ant-modal:visible').first().waitFor({ timeout: 10_000 });
  await settle(page, 500);
  await fillDemoForm(page);
  await page.mouse.move(0, 0);
  await settle(page, 500);
  shots.push(await shot(page, dir, 'form'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const discard = page.locator('.ant-modal-confirm').getByRole('button', { name: /放弃|离开/ });
  if (await discard.first().isVisible().catch(() => false)) await discard.first().click();
  await page.waitForTimeout(400);

  await page.goto('/profile');
  await page.locator('.profile-card').waitFor({ timeout: 30_000 });
  await settle(page, 900);
  shots.push(await shot(page, dir, 'user-center'));

  await mockAi(page);
  await page.goto('/home');
  await waitChart(page, 2);
  await page.locator('.ai-fab').waitFor({ timeout: 20_000 });
  await page.locator('.ai-fab').click();
  await page.locator('.ai-panel').waitFor();
  await page.getByPlaceholder('输入问题，回车发送').fill('分析当前用户数据');
  await page.locator('.ai-panel-footer').getByRole('button', { name: '发送' }).click();
  await page.locator('.ai-assistant-msg .ai-md').getByText('用户数据概览').waitFor({ timeout: 15_000 });
  await settle(page, 700);
  shots.push(await shot(page, dir, 'ai-assistant'));
  await page.locator('.ai-panel-header .ai-actions button').last().click();
  await page.waitForTimeout(300);

  await page.locator('[data-testid="theme-switch"]').click();
  await page.mouse.move(0, 0);
  await waitChart(page, 2);
  shots.push(await shot(page, dir, 'dark'));
  await page.locator('[data-testid="theme-switch"]').click();

  await restoreAi(page, aiState);
  await context.close();

  const mobileContext = await browser.newContext({
    baseURL: BASE,
    viewport: MOBILE,
    locale: 'zh-CN',
    deviceScaleFactor: 1,
    ignoreHTTPSErrors: true,
    isMobile: true,
    hasTouch: true,
  });
  await mobileContext.addInitScript(() => {
    try { localStorage.setItem('cube.angular.theme', 'light'); } catch { /* 隐私模式忽略 */ }
  });
  const mobilePage = await mobileContext.newPage();
  await login(mobilePage);
  await mobilePage.locator('.ant-message').first().waitFor({ state: 'hidden', timeout: 15_000 }).catch(() => {});
  await settle(mobilePage, 1_200);
  shots.push(await shot(mobilePage, dir, 'mobile'));
  await mobileContext.close();

  return shots;
}

function copyToEnglish() {
  const zh = path.join(OUT_ROOT, 'zh-CN');
  const en = path.join(OUT_ROOT, 'en-US');
  fs.mkdirSync(en, { recursive: true });
  for (const file of fs.readdirSync(zh)) {
    if (!file.endsWith('.png')) continue;
    fs.copyFileSync(path.join(zh, file), path.join(en, file));
  }
  log('en-US 复用中文截图（页面正文以中文为主）');
}

(async () => {
  const browser = await chromium.launch();
  const all = [];
  let aiState = null;
  let setupContext = null;
  let setupPage = null;
  let token = '';
  let seededIds = [];
  try {
    setupContext = await browser.newContext({ baseURL: BASE, ignoreHTTPSErrors: true });
    setupPage = await setupContext.newPage();
    token = await apiLogin(setupPage.request);
    aiState = await enableAi(setupPage, token);
    seededIds = await seed(setupPage, token);

    log('采集中文截图');
    all.push(...(await captureZh(browser, aiState)));
    copyToEnglish();
  } finally {
    if (setupPage && seededIds.length) await cleanup(setupPage, token, seededIds);
    if (setupContext) await setupContext.close();
    await browser.close();
  }
  const total = all.reduce((sum, s) => sum + s.size, 0);
  log(`完成：${all.length} 张，合计 ${(total / 1024 / 1024).toFixed(2)} MB`);
})();
