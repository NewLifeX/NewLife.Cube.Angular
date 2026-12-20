/**
 * 多标签页右键菜单：动作始终作用于被右键的目标标签，
 * 固定首页不可单独关闭，键盘与点击外部的基本行为可用。
 */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('多标签页右键菜单', () => {
  test('右键目标标签可关闭当前/其他，首页不可关闭当前', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/User');
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/User"]')).toBeVisible({ timeout: 30_000 });
    await page.goto('/Admin/Role');
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/Role"]')).toBeVisible({ timeout: 30_000 });

    // 右键非当前标签：关闭当前只关目标，不切走当前页面
    const userTab = page.locator('.tab-strip [data-tab-id="/Admin/User"]');
    await userTab.click({ button: 'right' });
    const menu = page.getByTestId('tab-context-menu');
    await expect(menu).toBeVisible();
    await expect(menu.locator('[data-action="close"]')).toBeEnabled();
    await menu.locator('[data-action="close"]').click();
    await expect(userTab).toHaveCount(0);
    await expect(page).toHaveURL(/\/Admin\/Role$/);

    // 首页固定标签：关闭当前禁用，但对其仍可关闭其他/全部
    await page.goto('/Admin/User');
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/User"]')).toBeVisible({ timeout: 30_000 });
    await page.locator('.tab-strip [data-tab-id="/home"]').click({ button: 'right' });
    const homeMenu = page.getByTestId('tab-context-menu');
    await expect(homeMenu).toBeVisible();
    await expect(homeMenu.locator('[data-action="close"]')).toBeDisabled();
    await expect(homeMenu.locator('[data-action="close-others"]')).toBeEnabled();
    await expect(homeMenu.locator('[data-action="close-all"]')).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(homeMenu).toHaveCount(0);

    // 对首页执行关闭其他：保留首页并回到首页，其他标签全部移除
    await page.locator('.tab-strip [data-tab-id="/home"]').click({ button: 'right' });
    await expect(menu.locator('[data-action="close"]')).toBeDisabled();
    await expect(menu.locator('[data-action="close-others"]')).toBeEnabled();
    await expect(menu.locator('[data-action="close-all"]')).toBeEnabled();
    await menu.locator('[data-action="close-others"]').click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.locator('.tab-strip')).toHaveCount(0);
  });

  test('刷新目标标签、关闭其他与键盘打开菜单', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/User');
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/User"]')).toBeVisible({ timeout: 30_000 });
    await page.goto('/Admin/Role');
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/Role"]')).toBeVisible({ timeout: 30_000 });

    // 右键刷新非当前标签：切到目标并重新取数
    const userTab = page.locator('.tab-strip [data-tab-id="/Admin/User"]');
    await userTab.click({ button: 'right' });
    const userResponse = page.waitForResponse(
      (response) =>
        response.request().method() === 'GET' &&
        /\/api\/Admin\/User(?:\?|$)/.test(response.url()),
      { timeout: 20_000 },
    );
    await page.getByTestId('tab-context-menu').locator('[data-action="refresh"]').click();
    await expect(page).toHaveURL(/\/Admin\/User$/);
    expect((await userResponse).status()).toBe(200);

    // 打开第三个标签后，右键第二个标签关闭其他，目标成为当前页
    await page.goto('/Admin/Department');
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/Department"]')).toBeVisible({ timeout: 30_000 });
    const userTabAgain = page.locator('.tab-strip [data-tab-id="/Admin/User"]');
    await userTabAgain.click({ button: 'right' });
    await page.getByTestId('tab-context-menu').locator('[data-action="close-others"]').click();
    await expect(page).toHaveURL(/\/Admin\/User$/);
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/Role"]')).toHaveCount(0);
    await expect(page.locator('.tab-strip [data-tab-id="/Admin/Department"]')).toHaveCount(0);

    // Shift+F10 打开目标标签的菜单；点击外部关闭
    await userTabAgain.focus();
    await page.keyboard.press('Shift+F10');
    await expect(page.getByTestId('tab-context-menu')).toBeVisible();
    await page.locator('.layout-content').click({ position: { x: 4, y: 4 } });
    await expect(page.getByTestId('tab-context-menu')).toHaveCount(0);
  });
});
