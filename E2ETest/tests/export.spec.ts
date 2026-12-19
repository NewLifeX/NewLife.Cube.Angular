import { expect, test, type Page } from '@playwright/test';
import { chooseSearchRole, login } from './helpers';

/**
 * 导出多格式（C-06 / 清单 §6.3）：Excel / Csv / Json / Xml / Zip 各一次，
 * 以及搜索条件透传到导出地址。
 */
const LIST_PATH = '/Admin/User';
const FORMATS = [
  { label: '导出 Excel', value: 'Excel' },
  { label: '导出 CSV', value: 'Csv' },
  { label: '导出 JSON', value: 'Json' },
  { label: '导出 XML', value: 'Xml' },
  { label: '导出 Zip', value: 'Zip' },
];

/** 打开导出下拉并点击指定格式项，返回真实下载地址 */
async function exportVia(page: Page, label: string, value: string): Promise<string> {
  // 上一轮下载后下拉可能仍处于打开状态，先关闭再打开，避免点击变成“收起”
  if (await page.locator('.ant-dropdown:visible').count()) {
    await page.keyboard.press('Escape');
    await expect(page.locator('.ant-dropdown:visible')).toHaveCount(0);
  }
  await page.getByRole('button', { name: /导\s*出/ }).click();
  const item = page.locator('.ant-dropdown:visible .ant-dropdown-menu-item').filter({ hasText: label });
  await expect(item).toBeVisible();
  const downloadPromise = page.waitForEvent('download', { timeout: 20_000 });
  await item.click();
  const download = await downloadPromise;
  const url = download.url();
  expect(url, `${label} 导出地址应带 format=${value}`).toContain(`format=${value}`);
  expect(download.suggestedFilename()).toMatch(/\.(xlsx|csv|json|xml|zip)$/i);
  return url;
}

test.describe('导出多格式', () => {
  test('Excel / Csv / Json / Xml / Zip 各打开一次对应格式的导出地址', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    for (const format of FORMATS) {
      const url = await exportVia(page, format.label, format.value);
      // 地址必须是同源单斜杠路径（历史缺陷 //Admin/User 被解析成主机名）
      const parsed = new URL(url);
      expect(parsed.origin).toBe(new URL(page.url()).origin);
      expect(parsed.pathname).toBe('/api/Admin/User/export');
    }
  });

  test('导出地址透传当前搜索条件', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    const search = page.locator('form.ant-form-inline').first();
    await chooseSearchRole(page, '管理员');
    await search.getByRole('button', { name: /搜索/ }).click();
    await expect(page.locator('tbody tr.ant-table-row').first()).toContainText('管理员');

    const url = await exportVia(page, '导出 CSV', 'Csv');
    expect(url).toContain('RoleId=1');
  });
});
