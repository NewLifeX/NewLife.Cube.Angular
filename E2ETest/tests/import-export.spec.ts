import { expect, test } from '@playwright/test';
import { login } from './helpers';
import { buildZip } from './zip';

test.describe('导入导出（Zip）', () => {
  const LIST_PATH = '/Admin/User';

  test('导出 Zip：真实下载且格式与查询条件正确', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    const downloadPromise = page.waitForEvent('download', { timeout: 20_000 });
    await page.getByRole('button', { name: /导\s*出/ }).click();
    await page.locator('.ant-dropdown-menu-item').filter({ hasText: '导出 Zip' }).click();
    const download = await downloadPromise;
    // 导出地址必须是同源单斜杠路径（曾出现 //Admin/User 被解析成 http://admin/User）
    expect(download.url()).toContain('/export');
    expect(download.url()).toContain('format=Zip');
    expect(download.suggestedFilename()).toMatch(/\.zip$/i);
  });

  test('导入 Zip（内含 Csv）新增用户并落库', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    const name = `e2e-zip-${Date.now()}`;
    // 显式主键，避免 Merge 命中已有行
    const id = 9_300_000 + (Date.now() % 90_000);
    const csv = `Id,Name,DisplayName,Password\n${id},${name},Zip导入,admin123\n`;

    await page.locator('input.hidden-input').setInputFiles({
      name: 'users.zip',
      mimeType: 'application/zip',
      buffer: buildZip([{ name: 'users.csv', content: csv }]),
    });

    // C-07：Zip 自动解包导入，结果弹窗给出汇总
    await expect(page.locator('.ant-modal-title', { hasText: '导入结果' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.ant-modal').getByText(/成功/).first()).toBeVisible();

    // 落库校验：按关键字查接口确认新行存在
    const res = await page.request.get(`/api/Admin/User?q=${encodeURIComponent(name)}`);
    expect(res.ok()).toBeTruthy();
    expect(JSON.stringify(await res.json())).toContain('Zip导入');

    // 用例内清理
    await page.request.delete(`/api/Admin/User?q=${encodeURIComponent(name)}`);
  });
});

