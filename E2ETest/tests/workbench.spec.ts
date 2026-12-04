import { expect, test } from '@playwright/test';
import { login } from './helpers';

/**
 * 工作台（E-01 / E-02 / 清单 §6.3）：卡片渲染 + 布局隐藏/保存/刷新保持/重置。
 */
test.describe('工作台与布局', () => {
  test('KPI 与内容卡片渲染', async ({ page }) => {
    await login(page);
    await expect(page.getByText('用户总数')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('系统信息').first()).toBeVisible();
    const widgets = page.locator('nz-card[data-widget]');
    await expect(widgets.first()).toBeVisible();
    expect(await widgets.count()).toBeGreaterThanOrEqual(3);
  });

  test('隐藏卡片后保存、刷新保持，重置可恢复', async ({ page }) => {
    await login(page);
    const widgets = page.locator('nz-card[data-widget]');
    await expect(widgets.first()).toBeVisible({ timeout: 30_000 });

    const name = await widgets.first().getAttribute('data-widget');
    const title = (await widgets.first().locator('.widget-header span').first().innerText()).trim();
    expect(name, '卡片缺少 data-widget 标识').toBeTruthy();

    // 编辑布局 → 隐藏第一张卡片
    await page.getByRole('button', { name: '编辑布局' }).click();
    await expect(page.getByText('拖动卡片调整顺序，点击隐藏按钮可隐藏卡片')).toBeVisible();
    await widgets.first().getByRole('button', { name: '隐藏' }).click();
    await expect(page.getByText('已隐藏的卡片')).toBeVisible();
    await expect(page.getByRole('button', { name: `${title}（点击恢复）` })).toBeVisible();
    await expect(page.locator(`nz-card[data-widget="${name}"]`)).toHaveCount(0);

    // 保存并刷新，布局应保持
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.getByText('布局已保存')).toBeVisible();
    await page.reload();
    await expect(page.getByText('用户总数')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(`nz-card[data-widget="${name}"]`)).toHaveCount(0);

    // 重置恢复默认布局（同时清理测试产生的用户级布局）
    await page.getByRole('button', { name: '编辑布局' }).click();
    await page.getByRole('button', { name: '重置', exact: true }).click();
    await expect(page.getByText('布局已重置')).toBeVisible();
    await page.getByRole('button', { name: '完成' }).click();
    // 监控卡片由 loader 每次加载时追加，重置后重新加载工作台确认恢复
    await page.reload();
    await expect(page.locator(`nz-card[data-widget="${name}"]`)).toBeVisible({ timeout: 30_000 });
  });
});
