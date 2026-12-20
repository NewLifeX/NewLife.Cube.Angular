/**
 * 设置中心补齐 XCode 与星尘配置表单。
 */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('设置中心扩展配置', () => {
  test('XCode 与星尘设置能加载真实元数据表单', async ({ page }) => {
    await login(page);
    await page.goto('/admin/settings/xcode');
    await expect(page.getByText('XCode 设置', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('form.ant-form').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.ant-alert-error')).toHaveCount(0);

    await page.goto('/admin/settings/star');
    await expect(page.getByText('星尘设置', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('form.ant-form').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.ant-alert-error')).toHaveCount(0);
  });
});
