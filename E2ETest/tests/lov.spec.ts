/**
 * 值集管理专页（H-06）：列表、新增定义、配置 JSON 与删除。
 */
import { expect, test, type Route } from '@playwright/test';
import { login } from './helpers';

interface LovRow {
  id: string;
  lovCode: string;
  name: string;
  type: string;
  source: string;
  enabled: boolean;
  createTime?: string;
}

const ENUM_CONFIG = {
  id: 'Enum.Status',
  lovCode: 'Enum.Status',
  name: '状态',
  type: 'ENUM',
  source: 'MANUAL',
  enabled: true,
  enumItems: [{ id: 1, value: '1', label: '启用', sort: 0, enabled: true }],
  listConfig: null,
  searchFields: [],
  tableColumns: [],
};

test.describe('值集管理', () => {
  test('展示列表并可新增定义、编辑配置和删除', async ({ page }) => {
    let rows: LovRow[] = [
      { id: 'Enum.Status', lovCode: 'Enum.Status', name: '状态', type: 'ENUM', source: 'MANUAL', enabled: true, createTime: '2026-12-20' },
    ];
    let posted: Record<string, unknown> | null = null;
    let savedConfig: Record<string, unknown> | null = null;
    let deletedId = '';
    const json = (route: Route, body: unknown) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

    await page.route('**/api/Admin/Lov**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname;
      if (path === '/api/Admin/Lov' && request.method() === 'GET') {
        return json(route, { code: 0, data: rows, page: { pageIndex: 1, pageSize: 10, totalCount: rows.length } });
      }
      if (path === '/api/Admin/Lov' && request.method() === 'POST') {
        posted = request.postDataJSON() as Record<string, unknown>;
        const row: LovRow = {
          ...(posted as unknown as LovRow),
          id: String(posted.lovCode),
          source: 'MANUAL',
          createTime: '2026-12-21',
        };
        rows = [...rows, row];
        return json(route, { code: 0, message: 'ok', data: { id: row.id } });
      }
      if (path === '/api/Admin/Lov/GetConfig' && request.method() === 'GET') {
        return json(route, ENUM_CONFIG);
      }
      if (path === '/api/Admin/Lov/SaveConfig' && request.method() === 'POST') {
        savedConfig = request.postDataJSON() as Record<string, unknown>;
        return json(route, { code: 0, message: 'ok', data: null });
      }
      if (path.startsWith('/api/Admin/Lov/') && request.method() === 'DELETE') {
        deletedId = decodeURIComponent(path.slice('/api/Admin/Lov/'.length));
        rows = rows.filter((item) => item.id !== deletedId);
        return json(route, { code: 0, message: 'ok', data: null });
      }
      if (path.startsWith('/api/Admin/Lov/') && request.method() === 'PUT') {
        return json(route, { code: 0, message: 'ok', data: null });
      }
      return route.continue();
    });

    await login(page);
    await page.goto('/Admin/Lov');
    await expect(page.getByRole('heading', { name: '值集管理' })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('tbody tr.ant-table-row').filter({ hasText: 'Enum.Status' })).toBeVisible();

    // 新增：按类型补全编码前缀
    await page.locator('[data-action="add"]').click();
    const formModal = page.locator('.ant-modal:visible');
    await formModal.locator('input[name="lovCode"]').fill('Grade');
    await formModal.locator('input[name="name"]').fill('等级');
    await formModal.getByRole('button', { name: '保存' }).click();
    await expect(page.locator('.ant-modal:visible')).toHaveCount(0);
    expect(posted).toMatchObject({ lovCode: 'Enum.Grade', name: '等级', type: 'ENUM', enabled: true });
    const gradeRow = page.locator('tbody tr.ant-table-row').filter({ hasText: 'Enum.Grade' });
    await expect(gradeRow).toBeVisible();

    // 配置：读取 GetConfig，编辑 enumItems 后提交
    await gradeRow.locator('[data-action="config"]').click();
    const configModal = page.locator('.ant-modal:visible');
    const textarea = configModal.locator('textarea[name="configJson"]');
    await expect(textarea).toHaveValue(/enumItems/);
    const config = JSON.parse(await textarea.inputValue()) as Record<string, unknown>;
    config.enumItems = [{ value: 'A', label: '甲', sort: 0, enabled: true }];
    await textarea.fill(JSON.stringify(config));
    await configModal.getByRole('button', { name: '保存' }).click();
    await expect(page.locator('.ant-modal:visible')).toHaveCount(0);
    expect(savedConfig).toMatchObject({ id: 'Enum.Grade', enumItems: [{ value: 'A', label: '甲' }] });

    // 删除
    page.once('dialog', (dialog) => void dialog.accept());
    await gradeRow.locator('[data-action="delete"]').click();
    await expect(gradeRow).toHaveCount(0);
    expect(deletedId).toBe('Enum.Grade');
  });
});
