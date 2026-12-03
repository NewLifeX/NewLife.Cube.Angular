import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('菜单与主题', () => {
  test('Ctrl+K 搜索菜单并回车跳转', async ({ page }) => {
    await login(page);
    await page.keyboard.press('Control+k');
    await expect(page.getByText('搜索菜单', { exact: true })).toBeVisible();
    await page.getByPlaceholder('输入菜单名称、拼音或地址，回车跳转').fill('学生');
    await expect(page.locator('.result .title', { hasText: '学生' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/School\/Student/);
  });

  test('多标签页与切换主题', async ({ page }) => {
    await login(page);
    // 通过菜单搜索在 SPA 内跳转，产生第二个标签页
    await page.keyboard.press('Control+k');
    await page.getByPlaceholder('输入菜单名称、拼音或地址，回车跳转').fill('字段');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/Test\/TestField/);
    await expect(page.locator('.tab-strip')).toBeVisible();
    await expect(page.locator('.tab-strip')).toContainText('字段类型测试');

    // 刷新后标签页从本地存储恢复
    await page.reload();
    await expect(page.locator('.tab-strip')).toContainText('字段类型测试');

    await page.getByRole('button', { name: '切换主题' }).click();
    await expect(page.locator('body')).toHaveClass(/dark-theme/);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
    await page.getByRole('button', { name: '切换主题' }).click();
    await expect(page.locator('body')).not.toHaveClass(/dark-theme/);
  });

  test('未知页面展示 404 错误页', async ({ page }) => {
    await login(page);
    await page.goto('/no-such-page');
    await expect(page.getByText('404', { exact: true })).toBeVisible();
    await expect(page.getByText('页面不存在', { exact: true })).toBeVisible();
  });

  test('界面语言下拉展示站点语言选项并切换英文菜单', async ({ page }) => {
    await login(page);
    await page.getByTitle('界面语言').click();
    await expect(page.getByText('English', { exact: true })).toBeVisible();
    await Promise.all([
      page.waitForEvent('load'),
      page.getByText('English', { exact: true }).click(),
    ]);
    await expect(page.getByText('System', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
  });
});
