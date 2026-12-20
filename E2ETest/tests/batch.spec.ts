import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiLogin, chooseSearchRole, login } from './helpers';

/**
 * 批量操作（C-08 / C-10）：批量停用/启用、批量删除、删除全部。
 * 测试数据统一 e2e6- 前缀，用例内清理。
 *
 * 最新 NewLife.Cube 元数据已不再下发旧的 Q 关键字字段：每个用例创建独立角色，
 * 通过真实“角色”多选筛选隔离测试用户，避免触碰其它数据。
 */
const LIST_PATH = '/Admin/User';

/** 新建角色，返回主键 */
async function createRole(
  request: APIRequestContext,
  headers: Record<string, string>,
  name: string,
): Promise<number> {
  const res = await request.post('/api/Admin/Role', {
    headers,
    data: { name, type: 2, enable: true },
  });
  expect(res.ok(), `新增角色 ${name} 应成功`).toBeTruthy();
  const id = (await res.json()).data?.id as number;
  expect(id, '新增角色应返回主键').toBeGreaterThan(0);
  return id;
}

/** 新建用户，返回主键 */
async function createUser(
  request: APIRequestContext,
  headers: Record<string, string>,
  name: string,
  roleId: number,
): Promise<number> {
  const res = await request.post('/api/Admin/User', {
    headers,
    data: { name, password: 'Test@123', roleId, enable: true },
  });
  expect(res.ok(), `新增用户 ${name} 应成功`).toBeTruthy();
  const body = await res.json();
  const id = body.data?.id as number;
  expect(id, '新增用户应返回主键').toBeGreaterThan(0);
  return id;
}

/** 按关键字读取用户列表（后端仍支持 q，用于断言真实落库） */
async function listUsers(page: Page, keyword: string): Promise<Record<string, unknown>[]> {
  const res = await page.request.get(`/api/Admin/User?q=${encodeURIComponent(keyword)}&pageSize=50`);
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return (body.data as Record<string, unknown>[]).filter((row) => String(row['name']).startsWith(keyword));
}

/** 勾选当前页全部行 */
async function checkAllRows(page: Page): Promise<void> {
  await page.locator('thead nz-checkbox, thead .ant-checkbox-wrapper').first().click();
}

/** 选中角色筛选并提交搜索，等待结果行数稳定 */
async function searchRole(page: Page, roleName: string, expected: number): Promise<void> {
  await chooseSearchRole(page, roleName);
  await page.locator('form.ant-form-inline').first().getByRole('button', { name: /搜索/ }).click();
  await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(expected);
}

test.describe('批量操作', () => {
  test('批量停用 / 启用并落库', async ({ page, request }) => {
    const stamp = Date.now();
    const prefix = `e2e6-batch-${stamp}`;
    const roleName = `e2e6-batch-role-${stamp}`;
    const token = await apiLogin(request);
    const headers = { Authorization: `bearer ${token}` };
    const ids: number[] = [];
    let roleId = 0;
    try {
      roleId = await createRole(request, headers, roleName);
      ids.push(await createUser(request, headers, `${prefix}-a`, roleId));
      ids.push(await createUser(request, headers, `${prefix}-b`, roleId));

      await login(page);
      await page.goto(LIST_PATH);
      await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
      await searchRole(page, roleName, 2);

      await checkAllRows(page);
      const bar = page.locator('.batch-bar');
      await expect(bar).toContainText('已选 2 项');

      // 批量停用
      await bar.getByRole('button', { name: /批量停用/ }).click();
      await page.locator('.ant-popover:visible').getByRole('button', { name: /确\s*定|OK/ }).click();
      await expect(page.locator('.ant-message')).toContainText(/成功/);
      await expect.poll(async () => (await listUsers(page, prefix)).every((row) => row['enable'] === false)).toBeTruthy();

      // 批量启用
      await page.locator('tbody tr.ant-table-row').first().waitFor();
      await checkAllRows(page);
      await page.locator('.batch-bar').getByRole('button', { name: /批量启用/ }).click();
      await page.locator('.ant-popover:visible').getByRole('button', { name: /确\s*定|OK/ }).click();
      await expect.poll(async () => (await listUsers(page, prefix)).every((row) => row['enable'] === true)).toBeTruthy();
    } finally {
      for (const id of ids) await request.delete(`/api/Admin/User/${id}`, { headers }).catch(() => undefined);
      await request.delete(`/api/Admin/User?q=${encodeURIComponent(prefix)}`, { headers }).catch(() => undefined);
      if (roleId > 0) await request.delete(`/api/Admin/Role/${roleId}`, { headers }).catch(() => undefined);
    }
  });

  test('批量删除选中记录', async ({ page, request }) => {
    const stamp = Date.now();
    const prefix = `e2e6-del-${stamp}`;
    const roleName = `e2e6-del-role-${stamp}`;
    const token = await apiLogin(request);
    const headers = { Authorization: `bearer ${token}` };
    let roleId = 0;
    try {
      roleId = await createRole(request, headers, roleName);
      await createUser(request, headers, `${prefix}-a`, roleId);
      await createUser(request, headers, `${prefix}-b`, roleId);

      await login(page);
      await page.goto(LIST_PATH);
      await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
      await searchRole(page, roleName, 2);

      await checkAllRows(page);
      await page.locator('.batch-bar').getByRole('button', { name: /删除选中/ }).click();
      await page.locator('.ant-popover:visible').getByRole('button', { name: /确\s*定|OK/ }).click();
      await expect(page.locator('.ant-message')).toContainText('批量删除成功');
      await expect.poll(async () => (await listUsers(page, prefix)).length).toBe(0);
    } finally {
      await request.delete(`/api/Admin/User?q=${encodeURIComponent(prefix)}`, { headers }).catch(() => undefined);
      if (roleId > 0) await request.delete(`/api/Admin/Role/${roleId}`, { headers }).catch(() => undefined);
    }
  });

  test('删除全部：无条件时拒绝，有条件时二次确认并按条件删除', async ({ page, request }) => {
    const stamp = Date.now();
    const prefix = `e2e6-all-${stamp}`;
    const roleName = `e2e6-all-role-${stamp}`;
    const token = await apiLogin(request);
    const headers = { Authorization: `bearer ${token}` };
    let roleId = 0;
    try {
      roleId = await createRole(request, headers, roleName);
      await createUser(request, headers, `${prefix}-a`, roleId);
      await createUser(request, headers, `${prefix}-b`, roleId);

      await login(page);
      await page.goto(LIST_PATH);
      await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

      // 无条件：高级菜单里的删除全部禁用，不会打开确认框
      await page.getByTestId('list-advanced').click();
      const menu = page.locator('.ant-dropdown:visible');
      const deleteAll = menu.locator('[data-action="delete-all"]');
      await expect(deleteAll).toHaveAttribute('aria-disabled', 'true');
      await expect(page.locator('.ant-modal').filter({ hasText: '删除全部' })).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);

      // 带条件：二次确认弹窗展示条件
      await searchRole(page, roleName, 2);
      await page.getByTestId('list-advanced').click();
      const enabledDeleteAll = page.locator('.ant-dropdown:visible [data-action="delete-all"]');
      await expect(enabledDeleteAll).toHaveAttribute('aria-disabled', 'false');
      await enabledDeleteAll.click();
      const modal = page.locator('.ant-modal').filter({ hasText: '删除全部' });
      await expect(modal).toBeVisible();
      await expect(modal).toContainText(`RoleId=${roleId}`);
      await expect(modal).toContainText('不可恢复');
      await modal.getByRole('button', { name: '删除' }).click();

      await expect(page.locator('.ant-message')).toContainText('已删除匹配的数据');
      await expect.poll(async () => (await listUsers(page, prefix)).length).toBe(0);
    } finally {
      await request.delete(`/api/Admin/User?q=${encodeURIComponent(prefix)}`, { headers }).catch(() => undefined);
      if (roleId > 0) await request.delete(`/api/Admin/Role/${roleId}`, { headers }).catch(() => undefined);
    }
  });
});
