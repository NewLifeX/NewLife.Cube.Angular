/**
 * 访问令牌自动续期：记住我登录保存刷新凭据，401 后刷新并重放原请求一次。
 */
import { expect, test } from '@playwright/test';

test.describe('访问令牌自动续期', () => {
  test('记住我登录后在 401 时刷新令牌并重放列表请求', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('请输入用户名').fill('admin');
    await page.getByPlaceholder('请输入密码').fill('admin');
    await page.locator('label[nz-checkbox]').click();
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await page.waitForURL('**/home', { timeout: 30_000 });

    expect(
      await page.evaluate(() => ({
        refreshToken: localStorage.getItem('cube.angular.refreshToken'),
        eligible: localStorage.getItem('cube.angular.tokenRefreshEligible'),
        user: localStorage.getItem('cube.angular.refreshUser'),
        remember: localStorage.getItem('cube.angular.rememberLogin'),
      })),
    ).toEqual({
      refreshToken: expect.any(String),
      eligible: 'true',
      user: 'admin',
      remember: 'true',
    });

    let injected = false;
    await page.route(/\/api\/Admin\/Role(?:\?|$)/, async (route) => {
      if (route.request().method() === 'GET' && !injected) {
        injected = true;
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ code: 401, message: 'token expired' }),
        });
        return;
      }
      await route.continue();
    });

    const refreshed = page.waitForResponse(
      (response) => response.url().endsWith('/Auth/Refresh') && response.request().method() === 'POST',
      { timeout: 20_000 },
    );
    await page.goto('/Admin/Role');
    const refreshResponse = await refreshed;
    expect(refreshResponse.status()).toBe(200);
    expect((await refreshResponse.json()).code).toBe(0);

    // 原请求已被共享请求层重放，列表仍正常显示
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible({ timeout: 30_000 });
    expect(injected).toBe(true);
  });
});
