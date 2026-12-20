/**
 * 文件管理页：真实路由接管、压缩/解压动作条件、类型筛选、目录与面包屑。
 *
 * 只 mock `/api/Admin/File` 列表接口，避免在演示站点创建/删除真实文件。
 */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

interface MockFile {
  name: string;
  fullName: string;
  directory: boolean;
  size?: string;
  lastWrite?: string;
  type?: string;
}

const FILES: Record<string, MockFile[]> = {
  '': [
    { name: 'docs', fullName: 'docs', directory: true },
    { name: 'readme.txt', fullName: 'readme.txt', directory: false, size: '12 B', lastWrite: '2026-12-01T10:00:00', type: 'txt' },
    { name: 'archive.zip', fullName: 'archive.zip', directory: false, size: '1 KB', lastWrite: '2026-12-01T10:00:00', type: 'zip' },
    { name: 'logo.png', fullName: 'logo.png', directory: false, size: '2 KB', lastWrite: '2026-12-01T10:00:00', type: 'png' },
    { name: 'app.db', fullName: 'app.db', directory: false, size: '5 KB', lastWrite: '2026-12-01T10:00:00', type: 'db' },
  ],
  docs: [
    { name: '..', fullName: '..', directory: true },
    { name: 'guide.md', fullName: 'docs/guide.md', directory: false, size: '1 KB', lastWrite: '2026-12-01T10:00:00', type: 'md' },
  ],
};

test.describe('文件管理', () => {
  test('真实菜单路由、压缩解压条件与类型筛选、目录面包屑', async ({ page }) => {
    await page.route('**/api/Admin/File*', async (route) => {
      if (route.request().method() !== 'GET') return route.continue();
      const url = new URL(route.request().url());
      const dir = url.searchParams.get('r') ?? '';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ code: 0, data: FILES[dir] ?? [] }),
      });
    });
    await login(page);
    await page.goto('/Admin/File');

    await expect(page.getByRole('heading', { name: '文件管理' })).toBeVisible({ timeout: 30_000 });
    const rows = page.locator('tbody tr.ant-table-row');
    await expect(rows).toHaveCount(5);
    const row = (name: string) => rows.filter({ hasText: name });

    // 只有普通文件可压缩；只有压缩包可解压
    await expect(row('readme.txt').locator('[data-action="compress"]')).toBeVisible();
    await expect(row('docs').locator('[data-action="compress"]')).toHaveCount(0);
    await expect(row('archive.zip').locator('[data-action="compress"]')).toHaveCount(0);
    await expect(row('archive.zip').locator('[data-action="decompress"]')).toBeVisible();
    await expect(row('app.db').locator('[data-action="compress"]')).toHaveCount(0);

    // 类型计数与筛选：目录始终保留
    const imageChip = page.locator('.file-chip').filter({ hasText: '图片' });
    await expect(imageChip.locator('.file-chip-count')).toHaveText('1');
    await imageChip.click();
    await expect(row('logo.png')).toBeVisible();
    await expect(row('readme.txt')).toHaveCount(0);
    await expect(row('docs')).toBeVisible();

    // 目录树/名称进入子目录时重置筛选并刷新面包屑
    await row('docs').getByText('docs', { exact: true }).click();
    await expect(page.locator('.file-breadcrumb')).toContainText('docs');
    await expect(page.locator('tbody tr.ant-table-row').filter({ hasText: 'guide.md' })).toBeVisible();
    await expect(page.locator('.file-chip.is-active')).toContainText('全部');

    // 面包屑根节点返回根目录
    await page.locator('.file-breadcrumb a').first().click();
    await expect(page.locator('.file-breadcrumb')).not.toContainText('docs');
    await expect(page.locator('tbody tr.ant-table-row').filter({ hasText: 'readme.txt' })).toBeVisible();
  });
});
