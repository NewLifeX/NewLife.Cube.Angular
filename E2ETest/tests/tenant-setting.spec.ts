/**
 * SPA-12 我的租户页面隔离验证（Playwright + 全量接口 mock）。
 *
 * 不启动真实 .NET 后端、不访问数据库或外网：/Auth、/Cube、/Notify 等接口全部由
 * page.route 截获。mock 使用真实 HttpOnly 租户 Cookie，并通过 allHeaders 读取 Cookie，
 * 按后端 X-Tenant 头 > X-Tenant-Id 头 > Cookie 的优先级解析当前租户。
 */
import { expect, test, type Page, type Request, type Route } from '@playwright/test';

interface SwitchCall {
  url: string;
  postData: string | null;
  headers: Record<string, string>;
}

interface ResolvedRequest {
  path: string;
  tenantId: number;
  headerTenant: string;
  headerTenantId: string;
  cookieTenant: string;
}

interface TenantState {
  isSystemAdmin?: boolean;
  failSwitch?: boolean;
  failLoad?: boolean;
  http400Switch?: boolean;
  http403Switch?: boolean;
  http401Switch?: boolean;
  business401Switch?: '401' | '4001';
  httpErrorSwitch?: boolean;
  networkSwitch?: boolean;
  resolved?: ResolvedRequest[];
}

interface PrepareOptions {
  initialTenantId?: number;
  oldTenantCode?: string;
  token?: string;
}

const TENANT_COOKIE = 'TenantId-MockCube';
const MOCK_HOST = new URL(process.env.E2E_MOCK_BASE_URL || 'http://127.0.0.1').hostname;
const tenantNames = [
  '租户一', '租户二', '租户三', '租户四', '租户五', '租户六', '租户七',
  '租户八', '租户九', '租户十', '租户十一', '租户十二', '租户十三',
];

/** 13 条成员关系：超过 NG-ZORRO 前端默认 10 条；第 3 条成员停用但租户启用，第 4 条租户停用 */
const tenantItems = tenantNames.map((name, index) => {
  const tenantId = index + 1;
  return {
    tenantId,
    code: `t${tenantId}`,
    name,
    enable: tenantId !== 3,
    tenantEnable: tenantId !== 4,
    roleNames: tenantId === 3 || tenantId === 4 ? '访客' : '管理员',
    joinTime: `2026-01-${String(tenantId).padStart(2, '0')}T00:00:00`,
  };
});

function fulfillJson(route: Route, body: unknown) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function cookieValue(cookieHeader: string | undefined, name: string): string {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return rest.join('=');
  }
  return '';
}

function tenantNameById(tenantId: number): string {
  if (tenantId === 0) return '';
  if (tenantId === 99) return '非成员租户';
  return tenantNames[tenantId - 1] || `#${tenantId}`;
}

function tenantCodeById(tenantId: number): string {
  if (tenantId === 0) return '';
  if (tenantId === 99) return 'ext';
  return `t${tenantId}`;
}

/** 与 TenantMembershipHelper 一致：租户启用且（系统管理员或成员启用）才可切换 */
function canSwitch(item: (typeof tenantItems)[number], state: TenantState): boolean {
  return item.tenantEnable !== false && (state.isSystemAdmin !== false || item.enable !== false);
}

/** 模拟 /Auth/Info 的 tenants：后端 GetSwitchable 只返回 canSwitch=true 的租户 */
function switchableTenants(state: TenantState) {
  return tenantItems.filter((item) => canSwitch(item, state));
}

/**
 * 模拟后端租户解析：X-Tenant 头 > X-Tenant-Id 头 > Cookie。
 * 必须用 allHeaders，request.headers() 不保证包含 Cookie。
 */
async function resolveTenant(request: Request): Promise<Omit<ResolvedRequest, 'path'>> {
  const headers = await request.allHeaders();
  const headerTenant = (headers['x-tenant'] || '').trim();
  const headerTenantId = (headers['x-tenant-id'] || '').trim();
  const cookieTenant = cookieValue(headers['cookie'], TENANT_COOKIE);
  if (headerTenant) {
    const hit = tenantItems.find((item) => item.code.toLowerCase() === headerTenant.toLowerCase());
    return { tenantId: hit ? hit.tenantId : -1, headerTenant, headerTenantId, cookieTenant };
  }
  if (headerTenantId) {
    return { tenantId: Number(headerTenantId), headerTenant, headerTenantId, cookieTenant };
  }
  return { tenantId: cookieTenant ? Number(cookieTenant) : 0, headerTenant, headerTenantId, cookieTenant };
}

async function installMocks(page: Page, state: TenantState, calls: SwitchCall[]) {
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());

    // 外部字体/Logo 等一律本地空响应，确保用例不访问外网
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      return route.fulfill({ status: 200, body: '' });
    }

    const path = url.pathname;
    const resolved = await resolveTenant(request);
    const tenantId = resolved.tenantId;
    if (/^\/Auth\/(Info|Tenants)$/i.test(path)) {
      (state.resolved ??= []).push({ path, ...resolved });
    }
    const userInfoData = {
      id: 1,
      name: 'alice',
      displayName: 'Alice',
      enableTenant: true,
      tenantId,
      tenantName: tenantNameById(tenantId),
      tenantCode: tenantCodeById(tenantId),
      isSystemAdmin: state.isSystemAdmin !== false,
      // 顶栏切换器只应看到后端的 GetSwitchable 结果
      tenants: switchableTenants(state).map((item) => ({ id: item.tenantId, code: item.code, name: item.name })),
    };
    if (/^\/Auth\/Info$/i.test(path)) {
      return fulfillJson(route, { code: 0, data: userInfoData });
    }
    // 新版共享包 profile() 改走 /api/Admin/User/Info（资料页含邮箱/手机验证状态）
    if (/^\/api\/Admin\/User\/Info$/i.test(path)) {
      return fulfillJson(route, { code: 0, data: userInfoData });
    }
    if (/^\/Auth\/Tenants$/i.test(path)) {
      if (state.failLoad) return fulfillJson(route, { code: 500, message: '租户列表不可用' });
      return fulfillJson(route, {
        code: 0,
        data: {
          enableTenant: true,
          currentTenantId: tenantId,
          isSystemAdmin: state.isSystemAdmin !== false,
          items: tenantItems.map((item) => ({
            ...item,
            isCurrent: item.tenantId === tenantId,
            canSwitch: canSwitch(item, state),
          })),
        },
      });
    }
    if (/^\/Auth\/SwitchTenant$/i.test(path)) {
      calls.push({ url: request.url(), postData: request.postData(), headers: await request.allHeaders() });
      if (state.networkSwitch) return route.abort('failed');
      if (state.http401Switch) {
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ code: 401, message: '登录已过期' }),
        });
      }
      if (state.business401Switch) {
        return fulfillJson(route, { code: Number(state.business401Switch), message: '登录已过期' });
      }
      if (state.http400Switch) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ code: 400, message: '租户已停用，无法切换' }),
        });
      }
      if (state.http403Switch) {
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ code: 403, message: '无权切换到该租户' }),
        });
      }
      if (state.httpErrorSwitch) {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ code: 500, message: '服务器繁忙，请稍后再试' }),
        });
      }
      if (state.failSwitch) return fulfillJson(route, { code: 500, message: '无法切换到该租户' });
      const target = Number(url.searchParams.get('tenantId'));
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'set-cookie': `${TENANT_COOKIE}=${target}; Path=/; HttpOnly; SameSite=Lax` },
        body: JSON.stringify({ code: 0, data: true, message: 'ok' }),
      });
    }
    if (/^\/Cube\/MenuTree$/i.test(path)) return fulfillJson(route, { code: 0, data: [] });
    if (/^\/Cube\/Site$/i.test(path)) {
      return fulfillJson(route, {
        code: 0,
        data: { name: '租户切换 Mock', logo: '', language: 'zh-CN', enableTenant: true },
      });
    }
    if (/^\/(Auth|Cube|Notify|Sso|Mfa|Ai|Admin)\//i.test(path)) {
      return fulfillJson(route, { code: 0, data: null });
    }

    return route.continue();
  });
}

async function prepare(page: Page, state: TenantState, calls: SwitchCall[], options: PrepareOptions = {}) {
  const initialTenantId = options.initialTenantId ?? 1;
  const oldTenantCode = options.oldTenantCode ?? 't1';
  await page.context().addCookies([
    {
      name: TENANT_COOKIE,
      value: String(initialTenantId),
      domain: MOCK_HOST,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  if (options.token) {
    await page.context().addCookies([
      {
        name: 'token',
        value: options.token,
        domain: MOCK_HOST,
        path: '/',
        httpOnly: false,
        sameSite: 'Lax',
      },
    ]);
  }
  await page.addInitScript(({ code }) => {
    // 首次加载写入旧租户头来源；刷新后不再回填，避免掩盖“切换后旧头未清”的问题
    if (!sessionStorage.getItem('cube.tenant-init')) {
      if (code) localStorage.setItem('cube.angular.tenant', code);
      else localStorage.removeItem('cube.angular.tenant');
      sessionStorage.setItem('cube.tenant-init', '1');
    }
    localStorage.setItem('cube.angular.lang', 'zh-CN');
  }, { code: oldTenantCode });
  await installMocks(page, state, calls);
}

function tenantRow(page: Page, name: string) {
  return page.locator('.ant-table-tbody tr').filter({ has: page.getByText(name, { exact: true }) });
}

function expectSwitchRequest(call: SwitchCall | undefined, tenantId: number) {
  expect(call).toBeTruthy();
  const url = new URL(call!.url);
  expect(url.pathname).toBe('/Auth/SwitchTenant');
  expect(url.searchParams.get('tenantId')).toBe(String(tenantId));
  expect(call!.postData ?? '').toBe('');
  // 登录时保存的旧租户头必须被清空，不能覆盖查询参数与新的租户 Cookie
  expect(call!.headers['x-tenant'] ?? '').toBe('');
  expect(call!.headers['x-tenant-id'] ?? '').toBe('');
}

async function tenantCookie(page: Page) {
  const cookies = await page.context().cookies();
  return cookies.find((item) => item.name === TENANT_COOKIE);
}

async function trackLoginNavigation(page: Page) {
  await page.addInitScript(() => {
    const state = window as unknown as { __loginNavigations?: number };
    state.__loginNavigations = 0;
    const original = window.history.pushState.bind(window.history);
    window.history.pushState = function (data: unknown, unused: string, url?: string | URL | null) {
      if (String(url ?? '').includes('/login')) state.__loginNavigations = (state.__loginNavigations ?? 0) + 1;
      return original(data, unused, url);
    };
  });
}

async function expectUnauthorizedRedirect(page: Page) {
  await expect.poll(() => {
    const url = new URL(page.url());
    return `${url.pathname}|${url.searchParams.get('redirect')}`;
  }).toBe('/login|/profile/tenants');
  const cookies = await page.context().cookies();
  expect(cookies.find((item) => item.name === 'token')?.value ?? '').toBe('');
  expect(await page.evaluate(() => (window as unknown as { __loginNavigations?: number }).__loginNavigations)).toBe(1);
}

async function switchFromTopbar(page: Page, tenantId: number) {
  await page.getByTestId('tenant-switch').click();
  await page.getByTestId(`tenant-option-${tenantId}`).click();
}

test('展示全部 13 条成员关系，超过 10 条仍可见可操作', async ({ page }) => {
  const state: TenantState = {};
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  await expect(page.getByText('我的租户', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.ant-table-tbody tr')).toHaveCount(13);
  await expect(page.getByText('租户十三', { exact: true })).toBeVisible();
  await expect(tenantRow(page, '租户十三').getByRole('button', { name: '切换租户' })).toBeVisible();

  const currentRow = tenantRow(page, '租户一');
  await expect(currentRow.getByText('当前租户').first()).toBeVisible();
  await expect(currentRow.getByRole('button', { name: '切换租户' })).toHaveCount(0);

  // 系统管理员：成员关系停用但租户启用，仍可切换
  const disabledMembership = tenantRow(page, '租户三');
  await expect(disabledMembership.getByText('已停用')).toBeVisible();
  await expect(disabledMembership.getByRole('button', { name: '切换租户' })).toBeVisible();

  // 租户停用：不可切换
  const disabledTenant = tenantRow(page, '租户四');
  await expect(disabledTenant.getByText('已停用')).toBeVisible();
  await expect(disabledTenant.getByText('不可切换')).toBeVisible();
  await expect(disabledTenant.getByRole('button', { name: '切换租户' })).toHaveCount(0);
});

test('/Auth/Info 的 tenants 模拟 GetSwitchable：只含可切换租户', async ({ page }) => {
  const state: TenantState = { isSystemAdmin: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  await page.getByTestId('tenant-switch').click();
  // 系统管理员：成员停用但租户启用的租户三在 GetSwitchable 中；租户停用的租户四不在
  await expect(page.getByTestId('tenant-option-3')).toBeVisible();
  await expect(page.getByTestId('tenant-option-4')).toHaveCount(0);
});

test('第 13 条成员关系可切换，证明前端不分页截断', async ({ page }) => {
  const state: TenantState = {};
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  const row13 = tenantRow(page, '租户十三');
  await expect(row13.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });

  const switchResponse = page.waitForResponse((response) => response.url().includes('/Auth/SwitchTenant'));
  await row13.getByRole('button', { name: '切换租户' }).click();
  await switchResponse;

  expectSwitchRequest(calls[0], 13);
  expect((await tenantCookie(page))?.value).toBe('13');
  await expect(row13.getByText('当前租户').first()).toBeVisible({ timeout: 15_000 });
  await expect(row13.getByRole('button', { name: '切换租户' })).toHaveCount(0);
});

test('系统管理员可切换成员关系停用但租户启用的租户', async ({ page }) => {
  const state: TenantState = { isSystemAdmin: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  const row3 = tenantRow(page, '租户三');
  await expect(row3.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });

  const switchResponse = page.waitForResponse((response) => response.url().includes('/Auth/SwitchTenant'));
  await row3.getByRole('button', { name: '切换租户' }).click();
  await switchResponse;

  expectSwitchRequest(calls[0], 3);
  expect((await tenantCookie(page))?.value).toBe('3');
  await expect(row3.getByText('当前租户').first()).toBeVisible({ timeout: 15_000 });
});

test('租户列表加载失败显示业务消息且不误报未开启多租户', async ({ page }) => {
  const state: TenantState = { failLoad: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  await expect(page.getByText('租户列表不可用').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('未开启多租户')).toHaveCount(0);
  await expect(page.locator('.ant-table-tbody tr')).toHaveCount(0);
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
});

test('个人资料页展示当前租户与我的租户摘要', async ({ page }) => {
  const state: TenantState = {};
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile');
  const summary = page.locator('.tenant-summary');
  await expect(summary).toBeVisible({ timeout: 15_000 });
  await expect(summary.getByText('当前租户')).toBeVisible();
  await expect(summary.locator('.tenant-tags').getByText('租户一', { exact: true })).toBeVisible();
  await expect(summary.locator('.tenant-tags').getByText('租户二', { exact: true })).toBeVisible();
  await expect(summary.getByRole('link', { name: '查看全部' })).toHaveAttribute('href', '/profile/tenants');
});

test('切换成功：查询参数、清空旧头、写入新 HttpOnly Cookie 并刷新读取', async ({ page }) => {
  // 初始 Cookie=3，但旧 X-Tenant=t1 存在，后端应优先解析 t1（当前租户一）
  const state: TenantState = {};
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls, { initialTenantId: 3, oldTenantCode: 't1' });

  await page.goto('/profile/tenants');
  const row1 = tenantRow(page, '租户一');
  const row2 = tenantRow(page, '租户二');
  await expect(row1.getByText('当前租户').first()).toBeVisible({ timeout: 15_000 });
  const before = await tenantCookie(page);
  expect(before?.value).toBe('3');
  expect(before?.domain).toBe(MOCK_HOST);
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible();

  const switchResponse = page.waitForResponse((response) => response.url().includes('/Auth/SwitchTenant'));
  await row2.getByRole('button', { name: '切换租户' }).click();
  await switchResponse;

  expectSwitchRequest(calls[0], 2);
  const cookie = await tenantCookie(page);
  expect(cookie?.value).toBe('2');
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.domain).toBe(MOCK_HOST);
  await expect(row2.getByText('当前租户').first()).toBeVisible({ timeout: 15_000 });
  await expect(row2.getByRole('button', { name: '切换租户' })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('cube.angular.tenant'))).toBeNull();

  // 刷新后的 mock 实际按 Cookie=2 解析，而不是只看浏览器 context 里的 Cookie
  const after = state.resolved?.filter((item) => item.path === '/Auth/Tenants').at(-1);
  expect(after?.tenantId).toBe(2);
  expect(after?.cookieTenant).toBe('2');
  expect(after?.headerTenant).toBe('');
});

test('业务错误只在本页内联提示一次，保留真实 message', async ({ page }) => {
  const state: TenantState = { failSwitch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expect(page.locator('.ant-alert').getByText('无法切换到该租户')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
  expectSwitchRequest(calls[0], 2);
  await expect(row2.getByText('当前租户')).toHaveCount(0);
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible();
});

test('HTTP 400 租户已停用：页面只提示一次保留后端 message', async ({ page }) => {
  const state: TenantState = { http400Switch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expect(page.locator('.ant-alert').getByText('租户已停用，无法切换')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.ant-alert')).toHaveCount(1);
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
});

test('HTTP 403：页面只提示一次保留后端 message', async ({ page }) => {
  const state: TenantState = { http403Switch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expect(page.locator('.ant-alert').getByText('无权切换到该租户')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.ant-alert')).toHaveCount(1);
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
});

test('HTTP 5xx：页面只提示一次保留后端 message', async ({ page }) => {
  const state: TenantState = { httpErrorSwitch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expect(page.locator('.ant-alert').getByText('服务器繁忙，请稍后再试')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.ant-alert')).toHaveCount(1);
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
});

test('网络错误：页面只提示一次使用本地兜底文案', async ({ page }) => {
  const state: TenantState = { networkSwitch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expect(page.locator('.ant-alert').getByText('切换租户失败')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.ant-alert')).toHaveCount(1);
  await expect(page.locator('.ant-message-notice')).toHaveCount(0);
});

test('顶栏 HTTP 400：只提示一次保留后端 message', async ({ page }) => {
  const state: TenantState = { http400Switch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  await expect(page.getByTestId('tenant-switch')).toBeVisible({ timeout: 15_000 });
  await switchFromTopbar(page, 2);

  const notices = page.locator('.ant-message-notice');
  await expect(notices.getByText('租户已停用，无法切换')).toBeVisible({ timeout: 10_000 });
  await expect(notices).toHaveCount(1);
  await expect(page.locator('.ant-alert')).toHaveCount(0);
});

test('顶栏 HTTP 403：只提示一次保留后端 message', async ({ page }) => {
  const state: TenantState = { http403Switch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  await expect(page.getByTestId('tenant-switch')).toBeVisible({ timeout: 15_000 });
  await switchFromTopbar(page, 2);

  const notices = page.locator('.ant-message-notice');
  await expect(notices.getByText('无权切换到该租户')).toBeVisible({ timeout: 10_000 });
  await expect(notices).toHaveCount(1);
  await expect(page.locator('.ant-alert')).toHaveCount(0);
});

test('顶栏 HTTP 5xx：只提示一次保留后端 message', async ({ page }) => {
  const state: TenantState = { httpErrorSwitch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  await expect(page.getByTestId('tenant-switch')).toBeVisible({ timeout: 15_000 });
  await switchFromTopbar(page, 2);

  const notices = page.locator('.ant-message-notice');
  await expect(notices.getByText('服务器繁忙，请稍后再试')).toBeVisible({ timeout: 10_000 });
  await expect(notices).toHaveCount(1);
  await expect(page.locator('.ant-alert')).toHaveCount(0);
});

test('顶栏网络错误：只提示一次使用本地兜底文案', async ({ page }) => {
  const state: TenantState = { networkSwitch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls);

  await page.goto('/profile/tenants');
  await expect(page.getByTestId('tenant-switch')).toBeVisible({ timeout: 15_000 });
  await switchFromTopbar(page, 2);

  const notices = page.locator('.ant-message-notice');
  await expect(notices.getByText('切换租户失败')).toBeVisible({ timeout: 10_000 });
  await expect(notices).toHaveCount(1);
  await expect(page.locator('.ant-alert')).toHaveCount(0);
});

test('租户 HTTP 401：清 token、单次跳转登录并保留原地址', async ({ page }) => {
  const state: TenantState = { http401Switch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls, { token: 'e2e-token' });
  await trackLoginNavigation(page);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expectUnauthorizedRedirect(page);
  expectSwitchRequest(calls[0], 2);
  expect(calls[0]!.headers['authorization']).toBe('e2e-token');
});

test('租户业务码 401：清 token、单次跳转登录并保留原地址', async ({ page }) => {
  const state: TenantState = { business401Switch: '401' };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls, { token: 'e2e-token' });
  await trackLoginNavigation(page);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expectUnauthorizedRedirect(page);
  expectSwitchRequest(calls[0], 2);
  expect(calls[0]!.headers['authorization']).toBe('e2e-token');
});

test('租户业务码 4001：清 token、单次跳转登录并保留原地址', async ({ page }) => {
  const state: TenantState = { business401Switch: '4001' };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls, { token: 'e2e-token' });
  await trackLoginNavigation(page);

  await page.goto('/profile/tenants');
  const row2 = tenantRow(page, '租户二');
  await expect(row2.getByRole('button', { name: '切换租户' })).toBeVisible({ timeout: 15_000 });
  await row2.getByRole('button', { name: '切换租户' }).click();

  await expectUnauthorizedRedirect(page);
  expectSwitchRequest(calls[0], 2);
  expect(calls[0]!.headers['authorization']).toBe('e2e-token');
});

test('顶栏租户 HTTP 401：清 token、单次跳转登录并保留原地址', async ({ page }) => {
  const state: TenantState = { http401Switch: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls, { token: 'e2e-token' });
  await trackLoginNavigation(page);

  await page.goto('/profile/tenants');
  await expect(page.getByTestId('tenant-switch')).toBeVisible({ timeout: 15_000 });
  await switchFromTopbar(page, 2);

  await expectUnauthorizedRedirect(page);
  expectSwitchRequest(calls[0], 2);
  expect(calls[0]!.headers['authorization']).toBe('e2e-token');
});
test('系统管理员进入非成员租户时当前名称来自 /Auth/Info tenantName', async ({ page }) => {
  const state: TenantState = { isSystemAdmin: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls, { initialTenantId: 99, oldTenantCode: '' });

  await page.goto('/profile/tenants');
  const current = page.locator('.tenant-current');
  await expect(current.getByText('非成员租户')).toBeVisible({ timeout: 15_000 });
  await expect(current).not.toHaveText(/^-$/);
  await expect(page.getByRole('button', { name: '返回管理后台' })).toBeVisible();
});

test('系统管理员返回管理后台：tenantId=0 原样下发并读取 Cookie=0', async ({ page }) => {
  const state: TenantState = { isSystemAdmin: true };
  const calls: SwitchCall[] = [];
  await prepare(page, state, calls, { initialTenantId: 2, oldTenantCode: 't2' });

  await page.goto('/profile/tenants');
  const consoleButton = page.getByRole('button', { name: '返回管理后台' });
  await expect(consoleButton).toBeVisible({ timeout: 15_000 });

  const switchResponse = page.waitForResponse((response) => response.url().includes('/Auth/SwitchTenant'));
  await consoleButton.click();
  await switchResponse;

  expectSwitchRequest(calls[0], 0);
  const cookie = await tenantCookie(page);
  expect(cookie?.value).toBe('0');
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.domain).toBe(MOCK_HOST);
  await expect(page.getByRole('button', { name: '返回管理后台' })).toHaveCount(0, { timeout: 15_000 });
  await expect(page.locator('.tenant-current').getByText('系统管理后台')).toBeVisible();
});
