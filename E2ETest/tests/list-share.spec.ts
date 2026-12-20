/**
 * 当前列表分享（SPA-61 / K-01）：生成带锁定查询条件的限时链接，
 * 接收页只读并通过 X-Share 头取数，不把分享凭据放进数据请求地址。
 */
import { expect, test } from '@playwright/test';
import { chooseSearchRole, login } from './helpers';

test.describe('当前列表分享', () => {
  test('生成分享、只读接收锁定条件并可撤销', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/User');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    // 带查询条件生成分享
    const search = page.locator('form.ant-form-inline').first();
    await chooseSearchRole(page, '管理员');
    await search.getByRole('button', { name: /搜索/ }).click();
    await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(1);

    await page.getByTestId('list-advanced').click();
    const shareResponse = page.waitForResponse(
      (response) => response.request().method() === 'GET' && response.url().includes('/api/Admin/User/share'),
      { timeout: 20_000 },
    );
    await page.locator('.ant-dropdown:visible [data-action="share"]').click();
    const shareBody = await (await shareResponse).json();
    expect(shareBody.code).toBe(0);
    const shareToken = shareBody.data.token as string;
    expect(shareToken).toBeTruthy();

    const shareInput = page.getByTestId('share-url');
    await expect(shareInput).toHaveValue(/\/Admin\/User\?.*RoleId=1.*token=/);
    const sharedUrl = await shareInput.inputValue();

    // 打开分享链接：锁定条件仍生效，列表只读，凭据只在请求头
    let sharedRequestUrl = '';
    let sharedHeader = '';
    page.on('request', (request) => {
      if (request.url().includes('/api/Admin/User/shared') && !request.url().includes('/shared/meta')) {
        sharedRequestUrl = request.url();
        sharedHeader = request.headers()['x-share'] ?? '';
      }
    });
    await page.goto(sharedUrl);
    await expect(page.getByTestId('share-readonly-banner')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('tbody tr.ant-table-row')).toHaveCount(1);
    await expect(page.locator('tbody tr.ant-table-row').first()).toContainText('管理员');
    await expect(page.getByRole('button', { name: /新增/ })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: '操作' })).toHaveCount(0);
    expect(sharedRequestUrl).toContain('/api/Admin/User/shared');
    expect(sharedRequestUrl).not.toContain('token=');
    expect(sharedHeader).toBe(shareToken);

    // 撤销分享：弹窗关闭，凭据不再可用（不删除任何业务数据）
    await page.goto('/Admin/User');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
    await page.getByTestId('list-advanced').click();
    await page.locator('.ant-dropdown:visible [data-action="share"]').click();
    await expect(page.getByTestId('share-url')).toBeVisible({ timeout: 20_000 });
    const revokeResponse = page.waitForResponse(
      (response) => response.request().method() === 'POST' && response.url().includes('/share/revoke'),
      { timeout: 20_000 },
    );
    await page.getByRole('button', { name: '撤销分享' }).click();
    expect((await (await revokeResponse).json()).code).toBe(0);
    await expect(page.locator('.ant-modal:visible')).toHaveCount(0);
  });
});
