import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/** 从语言下拉中选择目标语言，等待切换后的整页刷新 */
async function switchLanguage(page: Page, label: string): Promise<void> {
  await page.locator('[data-testid="language-switch"]').click();
  const item = page.locator('.ant-dropdown:visible').getByText(label, { exact: true });
  await expect(item).toBeVisible();
  await Promise.all([page.waitForEvent('load'), item.click()]);
}

/** 列表页表头文本（逗号连接），用于断言后端按 Accept-Language 下发的列头 */
async function headerText(page: Page): Promise<string> {
  return (await page.locator('thead th').allInnerTexts()).join(',');
}

test.describe('多语言切换', () => {
  test('中文 / English / 日本語：侧栏菜单、页面标题、列头与 html lang 即时同步', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/User');

    // 简体中文基线
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('.ant-layout-sider')).toContainText('系统管理');
    await expect(page.locator('.ant-breadcrumb')).toContainText('用户');
    await expect.poll(() => headerText(page)).toContain('名称');
    await expect(page.locator('[data-testid="language-switch"]')).toHaveAttribute('title', '界面语言');

    // 英文
    await switchLanguage(page, 'English');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(page.locator('.ant-layout-sider')).toContainText('System');
    await expect(page.locator('.ant-breadcrumb')).toContainText('User');
    await expect.poll(() => headerText(page)).toContain('Name');
    await expect(page.locator('[data-testid="language-switch"]')).toHaveAttribute('title', 'Language');

    // 日文（同时校验请求头 Accept-Language 与刷新后持久化）
    const menuRequest = page.waitForRequest((req) => req.url().includes('/Cube/MenuTree') && req.method() === 'GET');
    await switchLanguage(page, '日本語');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja-JP');
    await expect(page.locator('.ant-layout-sider')).toContainText('システム');
    await expect(page.locator('.ant-breadcrumb')).toContainText('ユーザー');
    await expect.poll(() => headerText(page)).toContain('名前');
    await expect(page.locator('[data-testid="language-switch"]')).toHaveAttribute('title', '表示言語');
    expect((await menuRequest).headers()['accept-language']).toBe('ja-JP');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja-JP');
    await expect(page.locator('.ant-layout-sider')).toContainText('システム');
    expect(await page.evaluate(() => localStorage.getItem('cube.angular.lang'))).toBe('ja-JP');
  });

  test('阿拉伯语切换为 RTL 布局', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/User');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

    await switchLanguage(page, 'العربية');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar-SA');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveClass(/\brtl\b/);
    await expect(page.locator('[data-testid="language-switch"]')).toHaveAttribute('title', 'لغة الواجهة');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    expect(await page.evaluate(() => localStorage.getItem('cube.angular.lang'))).toBe('ar-SA');
  });

  test('切换英文后搜索区标签与列头按后端元数据本地化', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/User');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await switchLanguage(page, 'English');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');

    // 搜索区与列头文案来自 /meta（Accept-Language 决定语言）
    const search = page.locator('form.ant-form-inline').first();
    for (const label of ['Role', 'Department', 'Gender', 'Online', 'Enabled']) {
      await expect(search.locator('nz-form-label', { hasText: label })).toBeVisible();
    }
    await expect(page.getByRole('columnheader', { name: 'Name', exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Nickname', exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Enabled', exact: true })).toBeVisible();
  });
});
