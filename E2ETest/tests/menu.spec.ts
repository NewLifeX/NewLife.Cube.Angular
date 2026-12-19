import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('菜单与主题', () => {
  test('Ctrl+K 搜索菜单并回车跳转', async ({ page }) => {
    await login(page);
    await page.keyboard.press('Control+k');
    const dialog = page.locator('.ant-modal:visible');
    await expect(dialog.getByText('搜索菜单', { exact: true })).toBeVisible();
    await dialog.getByPlaceholder('输入菜单名称、拼音或地址，回车跳转').fill('部门');
    await expect(dialog.locator('.result .title', { hasText: '部门' })).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/Admin\/Department/);
  });

  test('多标签页与切换主题', async ({ page }) => {
    await login(page);
    // 通过菜单搜索在 SPA 内跳转，产生第二个标签页
    await page.keyboard.press('Control+k');
    await page.locator('.ant-modal:visible').getByPlaceholder('输入菜单名称、拼音或地址，回车跳转').fill('部门');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/Admin\/Department/);
    await expect(page.locator('.tab-strip')).toBeVisible();
    await expect(page.locator('.tab-strip')).toContainText('部门');

    // 刷新后标签页从本地存储恢复
    await page.reload();
    await expect(page.locator('.tab-strip')).toContainText('部门');

    await page.locator('[data-testid="theme-switch"]').click();
    await expect(page.locator('body')).toHaveClass(/dark-theme/);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
    await page.locator('[data-testid="theme-switch"]').click();
    await expect(page.locator('body')).not.toHaveClass(/dark-theme/);
  });

  test('侧栏叶子菜单图标按语义区分', async ({ page }) => {
    await login(page);
    const menu = page.locator('nz-menu, .ant-menu').first();
    await expect(menu.getByText('系统管理', { exact: true })).toBeVisible();

    const icons = await menu.locator('li.ant-menu-item').evaluateAll((items) =>
      items.map((el) => {
        const label = el.querySelector('.ant-menu-title-content')?.textContent?.trim() || '';
        const icon = el.querySelector('[nz-icon], .anticon') as HTMLElement | null;
        const name = icon?.getAttribute('aria-label') || icon?.getAttribute('nztype') || '';
        return { label, name };
      }),
    );

    expect(icons.length).toBeGreaterThanOrEqual(10);
    const missing = icons.filter((item) => !item.name).map((item) => item.label);
    expect(missing, `缺少图标的菜单：${missing.join('、')}`).toEqual([]);
    const distinct = new Set(icons.map((item) => item.name)).size;
    expect(distinct).toBeGreaterThanOrEqual(Math.ceil(icons.length / 2));
  });

  test('未知页面展示 404 错误页', async ({ page }) => {
    await login(page);
    await page.goto('/no-such-page');
    await expect(page.getByText('404', { exact: true })).toBeVisible();
    await expect(page.getByText('页面不存在', { exact: true })).toBeVisible();
  });

  test('界面语言下拉展示站点语言选项并切换英文菜单', async ({ page }) => {
    await login(page);
    await page.locator('[data-testid="language-switch"]').click();
    await expect(page.getByText('English', { exact: true })).toBeVisible();
    await Promise.all([
      page.waitForEvent('load'),
      page.getByText('English', { exact: true }).click(),
    ]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await page.goto('/Admin/User');
    await expect(page.locator('.ant-layout-sider')).toContainText('Audit log');
  });
});
