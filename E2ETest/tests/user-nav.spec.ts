import { expect, request as playwrightRequest, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiLogin, login } from './helpers';

const NAV = '[data-testid="user-nav"]';

/** 读取管理员令牌，供设置开关与非管理员用例准备/清理数据。 */
async function adminHeaders(request: APIRequestContext): Promise<Record<string, string>> {
  const token = await apiLogin(request);
  return { Authorization: `bearer ${token}` };
}

/** 断言当前地址的 pathname 与目标查询参数。 */
async function expectTargetUrl(page: Page, path: string, params: Record<string, string>): Promise<void> {
  await expect
    .poll(() => {
      const url = new URL(page.url());
      return {
        pathname: url.pathname,
        params: Object.fromEntries(Object.keys(params).map((key) => [key, url.searchParams.get(key)])),
      };
    })
    .toEqual({ pathname: path, params });
}

test.describe('用户导航', () => {
  test('本人账户：资料与账号安全切换；开启多租户后我的租户出现并保持激活', async ({ page, request }) => {
    const headers = await adminHeaders(request);
    const settingRes = await request.get('/api/Admin/Cube', { headers });
    expect(settingRes.ok()).toBeTruthy();
    const settings = (await settingRes.json()).data as Record<string, unknown>;
    const originalTenant = settings['enableTenant'] === true;

    try {
      settings['enableTenant'] = true;
      const putRes = await request.put('/api/Admin/Cube', { headers, data: settings });
      expect(putRes.ok()).toBeTruthy();
      expect((await putRes.json()).code).toBe(0);

      await login(page);
      await page.goto('/profile');
      const nav = page.locator(NAV);
      await expect(nav).toBeVisible({ timeout: 20_000 });
      await expect(nav).toHaveAttribute('data-user-nav-kind', 'account');
      await expect(nav.locator('[data-user-nav-key]')).toHaveText([/资料/, /账号安全/, /我的租户/]);
      await expect(nav.locator('[aria-current="page"]')).toHaveText('资料');

      await nav.locator('[data-user-nav-key="security"]').click();
      await expect(page).toHaveURL(/\/profile\/security$/);
      await expect(nav.locator('[aria-current="page"]')).toHaveText('账号安全');
      await expect(page.locator('.ant-card-head-title', { hasText: '账号安全' })).toBeVisible();

      await nav.locator('[data-user-nav-key="tenants"]').click();
      await expect(page).toHaveURL(/\/profile\/tenants$/);
      await expect(nav.locator('[aria-current="page"]')).toHaveText('我的租户');
      await expect(page.locator('.tenants-card')).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('.tenants-alert')).toHaveCount(0);

      await page.reload();
      await expect(page.locator(`${NAV} [aria-current="page"]`)).toHaveText('我的租户', { timeout: 20_000 });
    } finally {
      settings['enableTenant'] = originalTenant;
      await request.put('/api/Admin/Cube', { headers, data: settings }).catch(() => undefined);
    }
  });

  test('本人账户：关闭多租户时只有资料与账号安全；租户页仍保留入口，无关页面不显示', async ({ page }) => {
    await login(page);
    await page.goto('/profile');
    const nav = page.locator(NAV);
    await expect(nav).toBeVisible({ timeout: 20_000 });
    await expect(nav.locator('[data-user-nav-key]')).toHaveText([/资料/, /账号安全/]);
    await expect(nav.locator('[data-user-nav-key="tenants"]')).toHaveCount(0);

    await page.goto('/profile/tenants');
    await expect(nav.locator('[data-user-nav-key]')).toHaveText([/资料/, /账号安全/, /我的租户/]);
    await expect(nav.locator('[aria-current="page"]')).toHaveText('我的租户');
    await expect(page.locator('.tenants-card')).toBeVisible({ timeout: 20_000 });

    await page.goto('/home');
    await expect(page.locator(NAV)).toHaveCount(0);
    await page.goto('/notify');
    await expect(page.locator(NAV)).toHaveCount(0);
  });

  test('管理员：从用户列表进入详情，依次切换六个入口并刷新仍可用', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/User');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
    const detailLink = page.locator('[data-testid="user-detail-link"]').first();
    await expect(detailLink).toBeVisible({ timeout: 20_000 });
    const href = await detailLink.getAttribute('href');
    const targetId = Number(new URL(href ?? '', page.url()).searchParams.get('Id'));
    expect(targetId).toBeGreaterThan(0);
    await detailLink.click();

    await expectTargetUrl(page, '/Admin/User/Detail', { Id: String(targetId) });
    const nav = page.locator(NAV);
    await expect(nav).toBeVisible({ timeout: 30_000 });
    await expect(nav).toHaveAttribute('data-user-nav-kind', 'user');
    await expect(nav).toHaveAttribute('data-target-id', String(targetId));
    await expect(page.locator('[data-testid="user-detail-content"]')).toBeVisible({ timeout: 30_000 });
    await expect(nav.locator('[aria-current="page"]')).toHaveText('资料详情');

    const requests: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (
        /\/api\/Admin\/(UserConnect|UserToken|OAuthLog|Log|NotificationRecord)(\?|$)/.test(url) &&
        new RegExp(`[?&]userId=${targetId}(?:&|$)`, 'i').test(url)
      ) {
        requests.push(url);
      }
    });

    const steps: Array<{ key: string; label: string; path: string; heading: string; extra?: Record<string, string> }> = [
      { key: 'binds', label: '关联账号', path: '/Admin/UserConnect', heading: '用户链接' },
      { key: 'tokens', label: '令牌', path: '/Admin/UserToken', heading: '用户令牌' },
      { key: 'oauth', label: 'OAuth 日志', path: '/Admin/OAuthLog', heading: 'OAuth日志' },
      { key: 'logs', label: '操作日志', path: '/Admin/Log', heading: '审计日志' },
      { key: 'notices', label: '通知记录', path: '/Admin/NotificationRecord', heading: '通知记录', extra: { channel: 'InApp' } },
    ];

    for (const step of steps) {
      await nav.locator(`[data-user-nav-key="${step.key}"]`).click();
      await expectTargetUrl(page, step.path, { userId: String(targetId), ...(step.extra ?? {}) });
      await expect(nav.locator('[aria-current="page"]')).toHaveText(step.label);
      await expect(page.locator('.layout-content')).toContainText(step.heading, { timeout: 30_000 });
      await expect(page.locator('.layout-content .ant-alert-error')).toHaveCount(0);
      await expect
        .poll(() => requests.some((url) => new URL(url).pathname === step.path.replace('/Admin', '/api/Admin')))
        .toBe(true);
    }

    expect(
      requests.some(
        (url) =>
          new URL(url).pathname === '/api/Admin/NotificationRecord' &&
          /[?&]channel=InApp(?:&|$)/i.test(url),
      ),
    ).toBe(true);
    await page.reload();
    await expect(page.locator(NAV)).toHaveAttribute('data-target-id', String(targetId), { timeout: 30_000 });
    await expect(page.locator(`${NAV} [aria-current="page"]`)).toHaveText('通知记录');
    await expectTargetUrl(page, '/Admin/NotificationRecord', { userId: String(targetId), channel: 'InApp' });
  });

  test('普通用户不能通过 ?userId= 获得他人用户导航或用户详情', async ({ page, request, baseURL }) => {
    // 清理请求使用独立管理员会话：页面稍后登录的是无权限用户，避免共享 cookie 影响管理员删除。
    const admin = await playwrightRequest.newContext({ baseURL });
    const suffix = Date.now();
    const roleName = `e2e-user-nav-role-${suffix}`;
    const userName = `e2e-user-nav-user-${suffix}`;
    let roleId = 0;
    let userId = 0;
    try {
      const headers = await adminHeaders(admin);
      const roleRes = await admin.post('/api/Admin/Role', {
        headers,
        data: { name: roleName, type: 2, enable: true, permission: '', dataScope: 0 },
      });
      expect(roleRes.ok()).toBeTruthy();
      roleId = (await roleRes.json()).data.id;

      const userRes = await admin.post('/api/Admin/User', {
        headers,
        data: { name: userName, password: 'Test@123', roleId, enable: true },
      });
      expect(userRes.ok()).toBeTruthy();
      userId = (await userRes.json()).data.id;

      await expect
        .poll(
          async () => {
            const res = await admin.post('/Auth/Login', { data: { username: userName, password: 'Test@123' } });
            return (await res.json()).code;
          },
          { timeout: 20_000 },
        )
        .toBe(0);

      await page.goto('/login');
      await page.getByPlaceholder('请输入用户名').fill(userName);
      await page.getByPlaceholder('请输入密码').fill('Test@123');
      await page.getByRole('button', { name: '登录', exact: true }).click();
      await page.waitForURL('**/home', { timeout: 30_000 });

      await page.goto('/Admin/User/Detail?userId=1');
      await expect(page.locator('[data-testid="user-detail-forbidden"]')).toBeVisible({ timeout: 30_000 });
      await expect(page.locator(NAV)).toHaveCount(0);
      await expect(page.locator('[data-testid="user-detail-content"]')).toHaveCount(0);

      await page.goto('/profile');
      const nav = page.locator(NAV);
      await expect(nav).toBeVisible({ timeout: 20_000 });
      await expect(nav).toHaveAttribute('data-user-nav-kind', 'account');
      await expect(nav).not.toHaveAttribute('data-target-id', /.+/);
    } finally {
      const headers = await adminHeaders(admin).catch(() => ({}));
      if (userId > 0) await admin.delete(`/api/Admin/User/${userId}`, { headers }).catch(() => undefined);
      if (roleId > 0) await admin.delete(`/api/Admin/Role/${roleId}`, { headers }).catch(() => undefined);
      await admin.dispose();
    }
  });
});

test.describe('用户导航：移动端与键盘', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('390px 管理员上下文两行、Rail 可横扫不撑破页面，Tab / Enter 可用', async ({ page, request }) => {
    const token = await apiLogin(request);
    const info = await (await request.get('/Auth/Info', { headers: { Authorization: `bearer ${token}` } })).json();
    const adminId = Number(info?.data?.id);
    expect(adminId).toBeGreaterThan(0);

    await page.goto('/login');
    await page.getByPlaceholder('请输入用户名').fill('admin');
    await page.getByPlaceholder('请输入密码').fill('admin');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await page.waitForURL('**/home', { timeout: 30_000 });
    await expect(page.locator('.app-header')).toBeVisible({ timeout: 20_000 });
    await page.goto(`/Admin/User/Detail?Id=${adminId}`);
    await expect(page.locator('[data-testid="user-detail-content"]')).toBeVisible({ timeout: 30_000 });
    const nav = page.locator(NAV);
    await expect(nav).toBeVisible();
    await expect(nav.locator('[aria-current="page"]')).toHaveText('资料详情');

    const before = await page.evaluate(() => {
      const root = document.documentElement;
      const scroll = document.querySelector('.user-nav-scroll') as HTMLElement;
      const context = document.querySelector('.user-nav-context') as HTMLElement;
      const rail = document.querySelector('.user-nav-rail') as HTMLElement;
      const navBox = document.querySelector('[data-testid="user-nav"]')!.getBoundingClientRect();
      return {
        docWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        scrollWidth: scroll.scrollWidth,
        scrollClientWidth: scroll.clientWidth,
        scrollRight: scroll.getBoundingClientRect().right,
        navRight: navBox.right,
        contextBottom: context.getBoundingClientRect().bottom,
        railTop: rail.getBoundingClientRect().top,
        overflowEnd: rail.classList.contains('is-overflow-end'),
      };
    });
    expect(before.docWidth).toBeLessThanOrEqual(before.clientWidth + 1);
    expect(before.scrollWidth).toBeGreaterThan(before.scrollClientWidth + 10);
    expect(before.scrollRight).toBeLessThanOrEqual(390);
    expect(before.navRight).toBeLessThanOrEqual(390);
    expect(before.contextBottom).toBeLessThanOrEqual(before.railTop + 2);
    await expect(page.locator('.user-nav-rail')).toHaveClass(/is-overflow-end/);

    await page.locator('.user-nav-scroll').evaluate((el) => {
      el.scrollLeft = el.scrollWidth;
      el.dispatchEvent(new Event('scroll'));
    });
    await expect(page.locator('.user-nav-rail')).toHaveClass(/is-overflow-start/);
    await expect(page.locator('.user-nav-rail')).not.toHaveClass(/is-overflow-end/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1)).toBe(true);

    const keys = ['basic', 'binds', 'tokens', 'oauth', 'logs', 'notices'];
    await page.locator('[data-user-nav-key="basic"]').focus();
    for (const key of keys.slice(1)) {
      await page.keyboard.press('Tab');
      await expect
        .poll(() => page.evaluate(() => document.activeElement?.getAttribute('data-user-nav-key')))
        .toBe(key);
    }
    const focusRing = await page.evaluate(() => {
      const style = getComputedStyle(document.activeElement as Element);
      return { outlineStyle: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth) };
    });
    expect(focusRing.outlineStyle).not.toBe('none');
    expect(focusRing.outlineWidth).toBeGreaterThanOrEqual(2);

    await page.evaluate(() => {
      (window as unknown as Record<string, string>)['__userNavMarker'] = 'kept';
    });
    await page.keyboard.press('Enter');
    await expectTargetUrl(page, '/Admin/NotificationRecord', { userId: String(adminId), channel: 'InApp' });
    await expect(nav.locator('[aria-current="page"]')).toHaveText('通知记录');
    expect(await page.evaluate(() => (window as unknown as Record<string, string>)['__userNavMarker'])).toBe('kept');
  });
});
