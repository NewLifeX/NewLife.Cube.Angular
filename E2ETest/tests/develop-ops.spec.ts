import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/**
 * 开发模式操作（C-09 / 清单 §6.3）：清空表 / 备份 / 还原入口可见 + 二次确认。
 * 只验证入口与确认框，不真正清空演示数据（确认框一律取消）。
 */
const LIST_PATH = '/Admin/User';

/** 打开“高级”下拉 */
async function openDevelop(page: Page): Promise<void> {
  await page.getByRole('button', { name: /高级/ }).click();
  await expect(page.locator('.ant-dropdown:visible')).toBeVisible();
}

test.describe('开发模式数据操作', () => {
  test('系统管理员在开发环境可见清空/备份/备份导出/还原入口', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await openDevelop(page);
    const items = page.locator('.ant-dropdown:visible .ant-dropdown-menu-item');
    for (const label of ['备份数据', '备份并导出', '还原备份', '清空数据表']) {
      await expect(items.filter({ hasText: label })).toBeVisible();
    }
  });

  test('清空数据表与还原备份均弹出二次确认，取消后不执行', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    const dialogs: string[] = [];
    page.on('dialog', async (dialog) => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    await openDevelop(page);
    await page.locator('.ant-dropdown:visible .ant-dropdown-menu-item').filter({ hasText: '清空数据表' }).click();
    await expect.poll(() => dialogs.length).toBe(1);
    expect(dialogs[0]).toContain('清空');
    expect(dialogs[0]).toContain('不可恢复');

    // 等下拉关闭动画结束再重新打开，避免点击被“元素不稳定”吞掉
    await page.keyboard.press('Escape');
    await expect(page.locator('.ant-dropdown:visible')).toHaveCount(0);
    await openDevelop(page);
    const restore = page.locator('.ant-dropdown:visible .ant-dropdown-menu-item').filter({ hasText: '还原备份' });
    await expect(restore).toBeVisible();
    await restore.click({ force: true });
    await expect.poll(() => dialogs.length).toBe(2);
    expect(dialogs[1]).toContain('还原备份');

    // 取消后数据仍在，且没有发起执行提示
    await expect(page.locator('tbody tr.ant-table-row').first()).toBeVisible();
    await expect(page.locator('.ant-message-notice').filter({ hasText: '操作成功' })).toHaveCount(0);
  });

  test('备份数据确认后执行并提示成功', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    page.on('dialog', (dialog) => dialog.accept());
    await openDevelop(page);
    await page.locator('.ant-dropdown:visible .ant-dropdown-menu-item').filter({ hasText: '备份数据' }).click();
    await expect(page.locator('.ant-message')).toContainText(/成功|备份/);
  });
});
