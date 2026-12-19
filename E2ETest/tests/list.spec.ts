import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('列表页', () => {
  // 演示实体的列表能力用内置 Admin/User 验证；演示库 School/Test 实体不在本仓宿主内
  const LIST_PATH = '/Admin/User';

  test('实体列表加载字段并支持列设置', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('th', { hasText: '编号' })).toBeVisible();

    await page.getByRole('button', { name: /列设置/ }).click();
    await expect(page.getByText('显示列与顺序')).toBeVisible();
    await expect(page.getByText('恢复默认')).toBeVisible();
  });

  test('新增表单必填项为空时拦截提交', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: /新增/ }).click();
    await expect(page.locator('.ant-modal-title')).toContainText('新增');
    await page.locator('.ant-modal-footer .ant-btn-primary').click();
    await expect(page.locator('.ant-modal .ant-alert-error')).toContainText('不能为空');
  });

  test('树形表格按层级展开与折叠', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/Menu');
    await expect(page.locator('th', { hasText: '节点名' })).toBeVisible({ timeout: 30_000 });
    const toggles = page.locator('.tree-toggle');
    await expect(toggles.first()).toBeVisible();
    const before = await page.locator('tbody tr').count();
    await toggles.first().click();
    await expect.poll(async () => page.locator('tbody tr').count()).toBeLessThan(before);
  });

  test('开发模式提供高级数据操作入口', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: /高级/ }).click();
    await expect(page.getByText('备份数据')).toBeVisible();
    await expect(page.getByText('清空数据表')).toBeVisible();
  });

  test('单对象配置页渲染表单并保存', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/Cube');
    await expect(page.locator('.ant-card-head-title', { hasText: '系统设置' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('调试', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: '保存', exact: true }).click();
    await expect(page.locator('.ant-message')).toContainText('保存成功');
  });

  test('表格/图表视图可切换', async ({ page }) => {
    await login(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: /图表/ }).click();
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /表格/ }).click();
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible();
  });
});
