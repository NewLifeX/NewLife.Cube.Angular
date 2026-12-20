/**
 * 通知发送页：必填校验与真实发送请求形状。
 */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('通知发送', () => {
  test('空提交拦截，填写后发送站内通知', async ({ page }) => {
    let payload: Record<string, unknown> | null = null;
    await page.route('**/api/Admin/NotificationSend/Send', async (route) => {
      payload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 0, message: 'ok', data: null }) });
    });
    await login(page);
    await page.goto('/Admin/NotificationSend');
    await expect(page.getByRole('heading', { name: '通知发送' })).toBeVisible({ timeout: 30_000 });

    await page.getByTestId('notification-send-submit').click();
    await expect(page.locator('.ant-message')).toContainText('请填写标题、内容并至少选择一个渠道');
    expect(payload).toBeNull();

    await page.locator('input[name="title"]').fill('E2E 通知');
    await page.locator('textarea[name="content"]').fill('通知正文');
    await page.getByTestId('notification-send-submit').click();
    await expect(page.locator('.ant-alert-success')).toContainText('通知已发送');
    expect(payload).toMatchObject({
      title: 'E2E 通知',
      content: '通知正文',
      category: 'System',
      level: 'Info',
      channels: ['InApp'],
    });
    expect(payload?.userIds).toBeUndefined();
  });
});
