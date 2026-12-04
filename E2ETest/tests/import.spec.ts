import { expect, test } from '@playwright/test';
import { login } from './helpers';

/**
 * 导入（C-07 / 清单 §6.3）：CSV 真实落库 + 非法文件明确报错。
 * Zip 导入已有用例见 import-export.spec.ts。
 */
const LIST_PATH = '/Admin/User';

test.describe('导入文件', () => {
  test('导入 CSV 新增用户并落库', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    const name = `e2e6-csv-${Date.now()}`;
    const id = 9_500_000 + (Date.now() % 90_000);
    const csv = `Id,Name,DisplayName,Password\n${id},${name},Csv导入,admin123\n`;

    await page.locator('input.hidden-input').setInputFiles({
      name: 'users.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(csv, 'utf8'),
    });

    const result = page.locator('.ant-modal').filter({ hasText: '导入结果' });
    await expect(result).toBeVisible({ timeout: 20_000 });
    await expect(result.locator('.import-summary')).toContainText('成功');
    await expect(result.locator('.import-summary .is-success')).toContainText('1');
    await result.getByRole('button', { name: '关闭' }).click();

    // 落库校验：按关键字查接口确认新行存在且昵称正确
    const res = await page.request.get(`/api/Admin/User?q=${encodeURIComponent(name)}`);
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    const row = (body.data as Record<string, unknown>[]).find((item) => item['name'] === name);
    expect(row, '导入的用户应能在列表接口查到').toBeTruthy();
    expect(row!['displayName']).toBe('Csv导入');

    // 用例内清理
    await page.request.delete(`/api/Admin/User/${row!['id']}`);
  });

  test('非法文件类型被前端拦截并提示支持范围', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await page.locator('input.hidden-input').setInputFiles({
      name: 'users.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Name\nbad\n', 'utf8'),
    });

    await expect(page.locator('.ant-message')).toContainText('不支持的文件类型');
    await expect(page.locator('.ant-message')).toContainText('.csv');
    // 未发起导入请求，未出现导入结果弹窗
    await expect(page.locator('.ant-modal').filter({ hasText: '导入结果' })).toHaveCount(0);
  });
});
