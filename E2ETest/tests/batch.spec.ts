import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { apiLogin, login } from './helpers';

/**
 * 批量操作（C-08 / C-10）：批量停用/启用、批量删除、删除全部。
 * 测试数据统一 e2e6- 前缀，用例内清理。
 */
const LIST_PATH = '/Admin/User';

/** 新建用户，返回主键 */
async function createUser(request: APIRequestContext, headers: Record<string, string>, name: string): Promise<number> {
  const res = await request.post('/api/Admin/User', {
    headers,
    data: { name, password: 'Test@123', enable: true },
  });
  expect(res.ok(), `新增用户 ${name} 应成功`).toBeTruthy();
  const body = await res.json();
  const id = body.data?.id as number;
  expect(id, '新增用户应返回主键').toBeGreaterThan(0);
  return id;
}

/** 按关键字读取用户列表 */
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

test.describe('批量操作', () => {
  test('批量停用 / 启用并落库', async ({ page, request }) => {
    const prefix = `e2e6-batch-${Date.now()}`;
    const token = await apiLogin(request);
    const headers = { Authorization: `bearer ${token}` };
    const ids: number[] = [];
    try {
      ids.push(await createUser(request, headers, `${prefix}-a`));
      ids.push(await createUser(request, headers, `${prefix}-b`));

      await login(page);
      await page.goto(LIST_PATH);
      await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

      const search = page.locator('form.ant-form-inline').first();
      await search.getByPlaceholder('请输入关键字').fill(prefix);
      await search.getByRole('button', { name: /搜索/ }).click();
      await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(2);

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
      for (const id of ids) await request.delete(`/api/Admin/User/${id}`, { headers });
      await request.delete(`/api/Admin/User?q=${encodeURIComponent(prefix)}`, { headers });
    }
  });

  test('批量删除选中记录', async ({ page, request }) => {
    const prefix = `e2e6-del-${Date.now()}`;
    const token = await apiLogin(request);
    const headers = { Authorization: `bearer ${token}` };
    try {
      await createUser(request, headers, `${prefix}-a`);
      await createUser(request, headers, `${prefix}-b`);

      await login(page);
      await page.goto(LIST_PATH);
      await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
      const search = page.locator('form.ant-form-inline').first();
      await search.getByPlaceholder('请输入关键字').fill(prefix);
      await search.getByRole('button', { name: /搜索/ }).click();
      await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(2);

      await checkAllRows(page);
      await page.locator('.batch-bar').getByRole('button', { name: /删除选中/ }).click();
      await page.locator('.ant-popover:visible').getByRole('button', { name: /确\s*定|OK/ }).click();
      await expect(page.locator('.ant-message')).toContainText('批量删除成功');
      await expect.poll(async () => (await listUsers(page, prefix)).length).toBe(0);
    } finally {
      await request.delete(`/api/Admin/User?q=${encodeURIComponent(prefix)}`, { headers });
    }
  });

  test('删除全部：无条件时拒绝，有条件时二次确认并按条件删除', async ({ page, request }) => {
    const prefix = `e2e6-all-${Date.now()}`;
    const token = await apiLogin(request);
    const headers = { Authorization: `bearer ${token}` };
    try {
      await createUser(request, headers, `${prefix}-a`);
      await createUser(request, headers, `${prefix}-b`);

      await login(page);
      await page.goto(LIST_PATH);
      await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

      // 无条件：直接拒绝
      await page.getByRole('button', { name: /删除全部/ }).click();
      await expect(page.locator('.ant-message')).toContainText('请先设置查询条件');
      await expect(page.locator('.ant-modal').filter({ hasText: '删除全部' })).toHaveCount(0);

      // 带条件：二次确认弹窗展示条件
      const search = page.locator('form.ant-form-inline').first();
      await search.getByPlaceholder('请输入关键字').fill(prefix);
      await search.getByRole('button', { name: /搜索/ }).click();
      await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(2);

      await page.getByRole('button', { name: /删除全部/ }).click();
      const modal = page.locator('.ant-modal').filter({ hasText: '删除全部' });
      await expect(modal).toBeVisible();
      await expect(modal).toContainText(`q=${prefix}`);
      await expect(modal).toContainText('不可恢复');
      await modal.getByRole('button', { name: '删除' }).click();

      await expect(page.locator('.ant-message')).toContainText('已删除匹配的数据');
      await expect.poll(async () => (await listUsers(page, prefix)).length).toBe(0);
    } finally {
      await request.delete(`/api/Admin/User?q=${encodeURIComponent(prefix)}`, { headers });
    }
  });
});
