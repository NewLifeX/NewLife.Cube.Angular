/**
 * 数据库管理专页（K-06）：真实路由、列表、连接串详情、结构/差异弹窗与表结构下载。
 *
 * Db 接口使用 mock，避免在演示站点生成备份或修改数据库；断言动作端点与请求参数。
 */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

const DBS = [
  {
    name: 'Main',
    type: 2,
    typeName: 'SQLite',
    connStr: 'Data Source=***',
    version: '3.50.0',
    driver: 'SQLite',
    driverVersion: '3.50.0',
    entities: 2,
    tables: 2,
    backups: 1,
  },
];

const SCHEMA = [
  {
    name: '用户',
    tableName: 'User',
    displayName: '用户',
    count: 5,
    columns: [
      { name: 'Id', columnName: 'Id', displayName: '编号', type: 'Int32', length: 4, primaryKey: true, identity: true, nullable: false },
      { name: 'Name', columnName: 'Name', displayName: '名称', type: 'String', length: 50, nullable: false },
    ],
  },
];

test.describe('数据库管理', () => {
  test('列表、连接串详情、结构/差异弹窗与表结构下载', async ({ page }) => {
    let downloadedName = '';
    await page.route('**/api/Admin/Db**', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname;
      if (path.endsWith('/tables') || path.endsWith('/entities')) {
        downloadedName = url.searchParams.get('name') ?? '';
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 0, data: SCHEMA }) });
      }
      if (path.endsWith('/diff')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            code: 0,
            data: [{ name: 'User', tableName: 'User', hasEntityModel: true, extraColumns: ['Ex1'], xmlFragment: '<Column Name="Ex1" />' }],
          }),
        });
      }
      if (path.endsWith('/Download')) {
        expect(url.searchParams.get('name')).toBe('Main');
        return route.fulfill({ status: 200, contentType: 'application/xml', body: '<Database />' });
      }
      if (path.endsWith('/Backup') && request.method() === 'POST') {
        expect(request.postDataJSON()).toEqual({ name: 'Main' });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 0, data: DBS }) });
      }
      if (path === '/api/Admin/Db' && request.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 0, data: DBS }) });
      }
      return route.continue();
    });

    await login(page);
    await page.goto('/Admin/Db');
    await expect(page.getByRole('heading', { name: '数据库管理' })).toBeVisible({ timeout: 30_000 });
    const row = page.locator('tbody tr.ant-table-row').filter({ hasText: 'Main' });
    await expect(row).toContainText('SQLite');
    await expect(row).toContainText('Data Source=***');

    // 连接串详情：完整展示已脱敏连接串与提示
    await row.getByRole('button', { name: '连接串详情' }).click();
    const connModal = page.locator('.ant-modal:visible');
    await expect(connModal).toContainText('Data Source=***');
    await expect(connModal).toContainText('连接串已脱敏');
    await connModal.getByRole('button', { name: '关闭' }).click();
    await expect(page.locator('.ant-modal:visible')).toHaveCount(0);

    // 实体数可点击打开实体结构
    await row.locator('td').nth(6).getByRole('button').click();
    await expect(page.locator('.ant-modal:visible')).toContainText('实体结构');
    await expect(page.locator('.ant-modal:visible')).toContainText('用户');
    await expect(page.locator('.ant-modal:visible')).toContainText('Id');
    expect(downloadedName).toBe('Main');
    await page.locator('.ant-modal:visible').getByRole('button', { name: '关闭' }).click();
    await expect(page.locator('.ant-modal:visible')).toHaveCount(0);

    // 模型差异
    await row.locator('[data-action="diff"]').click();
    const diffModal = page.locator('.ant-modal:visible');
    await expect(diffModal).toContainText('模型差异');
    await expect(diffModal).toContainText('Ex1');
    await expect(diffModal).toContainText('<Column Name="Ex1" />');
    await diffModal.getByRole('button', { name: '关闭' }).click();
    await expect(page.locator('.ant-modal:visible')).toHaveCount(0);

    // 下载表结构：真实浏览器下载
    const downloadPromise = page.waitForEvent('download', { timeout: 20_000 });
    await row.locator('[data-action="download-schema"]').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('Main.xml');

    // 备份动作使用 POST body {name}
    await row.locator('[data-action="backup"]').click();
    await expect(page.locator('.ant-message')).toContainText('数据库备份成功');
  });
});
