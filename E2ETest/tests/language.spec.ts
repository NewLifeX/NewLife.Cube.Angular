import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/** 从语言下拉中选择目标语言，等待切换后的整页刷新 */
async function switchLanguage(page: Page, label: string): Promise<void> {
  await page.locator('[data-testid="language-switch"]').click();
  const item = page.locator('.ant-dropdown:visible').getByText(label, { exact: true });
  await expect(item).toBeVisible();
  await Promise.all([page.waitForEvent('load'), item.click()]);
}

/** 登录页语言下拉：选择目标语言并等待刷新 */
async function switchLoginLanguage(page: Page, label: string): Promise<void> {
  await page.locator('[data-testid="login-language"]').click();
  const item = page.locator('.ant-select-item-option').getByText(label, { exact: true });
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
    await expect(page.locator('.ant-layout-sider')).toContainText('Audit log');
    await expect(page.locator('.ant-breadcrumb')).toContainText('User');
    await expect.poll(() => headerText(page)).toContain('Name');
    await expect(page.locator('[data-testid="language-switch"]')).toHaveAttribute('title', 'Language');

    // 日文（同时校验请求头 Accept-Language 与刷新后持久化）
    const menuRequest = page.waitForRequest((req) => req.url().includes('/Cube/MenuTree') && req.method() === 'GET');
    await switchLanguage(page, '日本語');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja-JP');
    await expect(page.locator('.ant-layout-sider')).toContainText('ユーザー');
    await expect(page.locator('.ant-breadcrumb')).toContainText('ユーザー');
    await expect.poll(() => headerText(page)).toContain('名前');
    await expect(page.locator('[data-testid="language-switch"]')).toHaveAttribute('title', '表示言語');
    expect((await menuRequest).headers()['accept-language']).toBe('ja-JP');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja-JP');
    await expect(page.locator('.ant-layout-sider')).toContainText('ユーザー');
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

  test('登录页正文随语言切换：主按钮与副标题本地化', async ({ page }) => {
    await page.goto('/login');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
    await expect(page.getByText('使用用户名、手机号或邮箱登录管理平台')).toBeVisible();

    await switchLoginLanguage(page, 'English');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByText('Sign in with your username, phone number or email')).toBeVisible();

    await switchLoginLanguage(page, '简体中文');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
  });

  test('登录后页面正文随语言切换：安全中心与列表工具栏，切回中文恢复', async ({ page }) => {
    await login(page);
    await page.goto('/profile/security');
    await expect(page.locator('.ant-card-head-title', { hasText: '账号安全' })).toBeVisible();
    await expect(page.getByRole('button', { name: '修改密码', exact: true })).toBeVisible();

    await switchLanguage(page, 'English');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(page.locator('.ant-card-head-title', { hasText: 'Account security' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Change password', exact: true })).toBeVisible();

    // 列表工具栏（动态页模板中的按钮）同样跟随语言
    await page.goto('/Admin/User');
    const addButton = page.locator('button:has(.anticon-plus)');
    await expect(addButton).toContainText('Add');
    await expect(page.getByRole('columnheader', { name: 'Name', exact: true })).toBeVisible();

    await switchLanguage(page, '简体中文');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(addButton).toContainText('新增');
    await page.goto('/profile/security');
    await expect(page.getByRole('button', { name: '修改密码', exact: true })).toBeVisible();
  });
});
