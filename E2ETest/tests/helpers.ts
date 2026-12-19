import { expect, type APIRequestContext, type Page } from '@playwright/test';

/** 演示站点内置管理员，可用环境变量覆盖 */
export const ADMIN = {
  username: process.env['ADMIN_USER'] || 'admin',
  password: process.env['ADMIN_PASS'] || 'admin',
};

/** 登录并等待进入工作台 */
export async function login(page: Page): Promise<void> {
  await page.goto('/login');
  await page.getByPlaceholder('请输入用户名').fill(ADMIN.username);
  await page.getByPlaceholder('请输入密码').fill(ADMIN.password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.waitForURL('**/home', { timeout: 30_000 });
  await expect(page.locator('.ant-layout-sider')).toBeVisible({ timeout: 20_000 });
}

/**
 * 在实体列表搜索区按角色筛选。
 *
 * 最新 NewLife.Cube 元数据不再下发旧的 Q/关键字字段，用户页改为角色、部门、
 * 性别、在线、启用、UserId（用户选择器）等条件；角色筛选稳定且数据源明确。
 */
export async function chooseSearchRole(page: Page, roleName: string): Promise<void> {
  const form = page.locator('form.ant-form-inline').first();
  const roleItem = form.locator('nz-form-item').filter({ hasText: '角色' }).first();
  await expect(roleItem).toBeVisible({ timeout: 15_000 });
  await roleItem.locator('nz-select').click();
  const input = roleItem.locator('input.ant-select-selection-search-input').first();
  await input.fill(roleName);
  const option = page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: roleName }).first();
  await expect(option).toBeVisible({ timeout: 15_000 });
  await option.click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
}

/** API 登录，返回访问令牌 */
export async function apiLogin(request: APIRequestContext): Promise<string> {
  const res = await request.post('/Auth/Login', { data: ADMIN });
  expect(res.ok(), 'API 登录应成功').toBeTruthy();
  const body = await res.json();
  expect(body.code).toBe(0);
  return body.data.access_token ?? body.data.accessToken;
}

/** 读取魔方设置并修改 AI 开关；返回恢复函数 */
export async function setAiSwitch(
  request: APIRequestContext,
  token: string,
  enabled: boolean,
): Promise<{ originalSwitch: boolean; restore: () => Promise<void> }> {
  const headers = { Authorization: `bearer ${token}` };
  const res = await request.get('/api/Admin/Cube', { headers });
  const body = await res.json();
  const settings = body.data as Record<string, unknown>;
  const originalSwitch = settings['aiSwitch'] === true;

  const next = { ...settings, aiSwitch: enabled };
  const putRes = await request.put('/api/Admin/Cube', { headers, data: next });
  expect(putRes.ok(), '保存 AI 开关应成功').toBeTruthy();

  return {
    originalSwitch,
    restore: async () => {
      await request.put('/api/Admin/Cube', {
        headers,
        data: { ...settings, aiSwitch: originalSwitch },
      });
    },
  };
}
