import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('认证', () => {
  test('登录页展示站点品牌与登录表单', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));

    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /新生命用户中心/ })).toBeVisible();
    await expect(page.getByPlaceholder('请输入用户名')).toBeVisible();
    await expect(page.getByPlaceholder('请输入密码')).toBeVisible();
    await expect(page.getByText('沪ICP备10000000号')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('空表单提示输入用户名和密码', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: '登录', exact: true }).click();
    await expect(page.locator('.ant-message')).toContainText('请输入用户名和密码');
  });

  test('管理员登录后进入工作台并加载菜单', async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL(/\/home/);
    await expect(page.getByText('系统管理').first()).toBeVisible({ timeout: 20_000 });
  });

  test('账号中心入口可打开个人资料与安全设置', async ({ page }) => {
    await login(page);
    await page.goto('/profile');
    await expect(page.getByText('个人资料', { exact: false }).first()).toBeVisible();
    await page.goto('/profile/security');
    await expect(page.getByText('修改密码', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: '注销账号' })).toBeVisible();
  });
});
