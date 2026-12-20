/**
 * 登录前租户上下文：提示、下拉切换、租户级品牌/文案与非法租户错误。
 */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

const TENANTS = [
  { id: 1, code: 'tenant-a', name: '甲租户' },
  { id: 2, code: 'tenant-b', name: '乙租户' },
];

function loginConfig(tenant?: string | null) {
  const hit = TENANTS.find((item) => item.code === tenant);
  return {
    code: 0,
    data: {
      enableTenant: true,
      loginShowTenant: true,
      loginTenantSwitch: true,
      code: hit?.code ?? 'tenant-a',
      tenantName: hit?.name ?? '甲租户',
      tenants: TENANTS,
      login: { password: true, sms: false, mail: false, captcha: false },
      register: { enabled: false },
      oauth: [],
      security: {},
    },
  };
}

test.describe('登录页租户上下文', () => {
  test('显示当前租户并可在登录前切换，品牌与文案同步变化', async ({ page }) => {
    await page.route('**/Auth/LoginConfig*', async (route) => {
      const url = new URL(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(loginConfig(url.searchParams.get('tenant'))),
      });
    });
    await page.route('**/Cube/Site*', async (route) => {
      const url = new URL(route.request().url());
      const tenant = url.searchParams.get('tenant');
      const brand = tenant === 'tenant-b' ? '乙品牌' : '甲品牌';
      const copyright = tenant === 'tenant-b' ? '乙版权' : '甲版权';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 0, data: { name: brand, copyright, language: { current: 'zh-CN' } } }),
      });
    });

    await page.goto('/login?tenant=tenant-a');
    const context = page.getByTestId('login-tenant-context');
    await expect(context).toContainText('正在登录：甲租户');
    await expect(page.getByRole('heading', { name: /甲品牌/ })).toBeVisible();
    await expect(page.getByText('甲版权')).toBeVisible();

    await page.getByTestId('login-tenant-switch').click();
    await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: '乙租户' }).click();

    await expect(context).toContainText('正在登录：乙租户');
    await expect(page.getByRole('heading', { name: /乙品牌/ })).toBeVisible();
    await expect(page.getByText('乙版权')).toBeVisible();
    await expect(page.locator('input[name="username"]')).toBeVisible();
  });

  test('非法租户给出明确错误而不是静默落到其他租户', async ({ page }) => {
    await page.route('**/Auth/LoginConfig*', async (route) => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('tenant') === 'missing') {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ code: 400, message: '租户不存在' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(loginConfig(null)),
      });
    });

    await page.goto('/login?tenant=missing');
    await expect(page.locator('.ant-alert-error')).toContainText('租户不存在');
  });

  test('退出登录清空本地租户提示与刷新令牌', async ({ page }) => {
    await login(page);
    await page.evaluate(() => {
      localStorage.setItem('cube.angular.tenant', 'tenant-a');
      localStorage.setItem('cube.angular.refreshToken', 'stale-refresh');
    });
    await page.locator('.user-trigger').click();
    await page.getByRole('listitem').filter({ hasText: '退出登录' }).click();
    await page.waitForURL(/\/login/);
    expect(await page.evaluate(() => localStorage.getItem('cube.angular.tenant'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('cube.angular.refreshToken'))).toBeNull();
  });
});
