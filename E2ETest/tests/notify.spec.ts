import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/**
 * 通知（F-01 / F-02 / 清单 §6.3）：铃铛未读数、最近消息、消息中心列表与已读。
 * 站内信数据用路由夹具注入（演示库没有稳定可造的站内信），断言仍走真实请求契约。
 */
const ITEMS = [
  { id: 101, bizId: 'e2e-biz-101', title: 'E2E 通知一', content: '第一条内容', category: 'Business', level: 'Info', read: false, createTime: '2026-12-04 10:00:00' },
  { id: 102, bizId: 'e2e-biz-102', title: 'E2E 通知二', content: '第二条内容', category: 'Security', level: 'Warning', read: false, createTime: '2026-12-04 09:00:00' },
  { id: 103, bizId: 'e2e-biz-103', title: 'E2E 通知三', content: '第三条内容', category: 'Business', level: 'Info', read: true, createTime: '2026-12-03 09:00:00' },
];

interface NotifyMock {
  count: number;
  readRequests: Array<Record<string, unknown>>;
  readAll: number;
}

/** 注入 /Notify/* 夹具 */
async function mockNotify(page: Page): Promise<NotifyMock> {
  const state: NotifyMock = { count: 2, readRequests: [], readAll: 0 };

  await page.route('**/Notify/Count', (route) =>
    route.fulfill({ json: { code: 0, message: null, data: { count: state.count } } }),
  );
  await page.route(/.*\/Notify\/Recent(\?.*)?$/, (route) =>
    route.fulfill({ json: { code: 0, message: null, data: ITEMS.filter((item) => !item.read) } }),
  );
  await page.route(/.*\/Notify\/List(\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        code: 0,
        message: null,
        data: { items: ITEMS, totalCount: ITEMS.length, pageIndex: 1, pageSize: 20 },
      },
    }),
  );
  await page.route(/.*\/Notify\/Detail(\?.*)?$/, (route) =>
    route.fulfill({ json: { code: 0, message: null, data: ITEMS[0] } }),
  );
  await page.route(/.*\/Notify\/Incremental(\?.*)?$/, (route) =>
    route.fulfill({ json: { code: 0, message: null, data: [] } }),
  );
  await page.route(/.*\/Notify\/StreamTicket$/, (route) =>
    route.fulfill({ status: 200, json: { code: 0, message: null, data: { ticket: 'e2e-ticket' } } }),
  );
  // SSE 保持空流，避免真实后端推送的未读数覆盖夹具
  await page.route(/.*\/Notify\/Stream(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': e2e\n\n' }),
  );
  await page.route(/.*\/Notify\/Read$/, async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    state.readRequests.push(body);
    state.count = Math.max(0, state.count - 1);
    await route.fulfill({ json: { code: 0, message: null, data: true } });
  });
  await page.route(/.*\/Notify\/ReadAll$/, async (route) => {
    state.readAll += 1;
    state.count = 0;
    await route.fulfill({ json: { code: 0, message: null, data: { count: 0 } } });
  });
  return state;
}

test.describe('通知铃铛与消息中心', () => {
  test('铃铛显示未读数与最近消息，点击后标记已读', async ({ page }) => {
    const state = await mockNotify(page);
    await login(page);

    const bell = page.locator('.bell');
    await expect(bell.locator('.ant-badge-count')).toHaveAttribute('title', '2');
    await bell.locator('button[aria-label="通知"]').click();
    await expect(page.getByText('最近消息')).toBeVisible();
    await expect(page.locator('.bell-item')).toHaveCount(2);
    await expect(page.locator('.bell-item', { hasText: 'E2E 通知一' })).toBeVisible();

    await page.locator('.bell-item', { hasText: 'E2E 通知一' }).click();
    await expect.poll(() => state.readRequests.length).toBe(1);
    expect(state.readRequests[0]['id']).toBe(101);
    expect(state.readRequests[0]['bizId']).toBe('e2e-biz-101');
    expect(state.readRequests[0]['channel']).toBe('InApp');
    // 标记已读后未读数刷新
    await expect(bell.locator('.ant-badge-count')).toHaveAttribute('title', '1');
  });

  test('消息中心列表渲染并支持全部已读', async ({ page }) => {
    const state = await mockNotify(page);
    await login(page);
    await page.goto('/notify');

    await expect(page.locator('.page-title', { hasText: '消息中心' })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('.notify-item')).toHaveCount(3);
    await expect(page.locator('.notify-item', { hasText: 'E2E 通知二' })).toBeVisible();
    await expect(page.getByText('未读 2 条')).toBeVisible();

    // 打开未读消息即自动标记已读（并发一次 /Notify/Read）
    await page.locator('.notify-item', { hasText: 'E2E 通知二' }).click();
    await expect.poll(() => state.readRequests.length).toBe(1);
    expect(state.readRequests.every((body) => body['channel'] === 'InApp')).toBeTruthy();
    expect(state.readRequests.map((body) => body['id'])).toContain(102);
    await expect(page.getByText('未读 1 条')).toBeVisible();

    // 全部已读
    await page.getByRole('button', { name: /全部已读/ }).click();
    await expect.poll(() => state.readAll).toBe(1);
    await expect(page.getByText('未读 0 条')).toBeVisible();
  });
});
