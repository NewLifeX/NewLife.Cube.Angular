/**
 * 全链路手工冒烟 E2E（《皮肤功能清单》§6.4）
 *
 * 登录 → 工作台 → 主题/语言 → 列表 → 搜索 → 新增 → 导出 → 消息中心 →
 * 个人中心/安全中心 → 退出。每一步都校验真实数值、请求或下载，不做空断言。
 * 用例内新增的数据在退出前用 API 删除，不触碰演示库既有数据。
 */
import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

test.setTimeout(120_000);

const ROW = 'tbody tr.ant-table-row';
const KEYWORD = '请输入关键字';

/** 从文本中读取第一个数字（兼容千分位） */
function firstNumber(text: string | null | undefined): number {
  const match = /-?[\d,]+/.exec(text || '');
  return match ? Number(match[0].replace(/,/g, '')) : NaN;
}

/** 在搜索区按关键字查询，返回列表接口的响应数据 */
async function search(page: Page, keyword: string): Promise<{ status: number; rows: number }> {
  const responsePromise = page.waitForResponse(
    (r) =>
      r.request().method() === 'GET' &&
      r.url().includes('/api/Admin/User?') &&
      r.url().includes(`q=${encodeURIComponent(keyword)}`),
    { timeout: 20000 },
  );
  await page.getByPlaceholder(KEYWORD).fill(keyword);
  await page.locator('form.ant-form-inline').first().getByRole('button', { name: /搜索/ }).click();
  const response = await responsePromise;
  const body = await response.json();
  return { status: response.status(), rows: Array.isArray(body.data) ? body.data.length : -1 };
}

test('登录 → 工作台 → 列表/搜索/新增/导出 → 通知 → 个人/安全中心 → 退出', async ({ page }) => {
  const name = `journey-${Date.now()}`;
  let created = false;

  try {
    // ── 1. 登录 admin/admin → 工作台 KPI 真实数值 ─────────────────────────
    await login(page);
    await expect(page.getByText('用户总数')).toBeVisible({ timeout: 30_000 });
    const kpiCards = page.locator('nz-card.kpi');
    expect(await kpiCards.count()).toBeGreaterThanOrEqual(3);
    const kpiValue = firstNumber(await kpiCards.filter({ hasText: '用户总数' }).locator('.ant-statistic-content').innerText());
    expect(kpiValue, '用户总数应为真实数值').toBeGreaterThan(0);

    // ── 2. 主题切换：html[data-theme] 与本地持久化同步变化，再切回 ───────
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    const nextTheme = initialTheme === 'dark' ? 'light' : 'dark';
    await page.locator('[data-testid="theme-switch"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', nextTheme);
    if (nextTheme === 'dark') await expect(page.locator('body')).toHaveClass(/dark-theme/);
    else await expect(page.locator('body')).not.toHaveClass(/dark-theme/);
    expect(await page.evaluate(() => localStorage.getItem('cube.angular.theme'))).toBe(nextTheme);
    await page.locator('[data-testid="theme-switch"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', initialTheme || 'light');

    // ── 3. 语言切换：英文侧栏/列头与 html lang，再切回中文 ────────────────
    await page.goto('/Admin/User');
    await expect(page.getByRole('columnheader', { name: '名称', exact: true })).toBeVisible({ timeout: 30_000 });
    await page.locator('[data-testid="language-switch"]').click();
    const english = page.locator('.ant-dropdown:visible').getByText('English', { exact: true });
    await expect(english).toBeVisible();
    await Promise.all([page.waitForEvent('load'), english.click()]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
    await expect(page.locator('.ant-layout-sider')).toContainText('System');
    await expect(page.getByRole('columnheader', { name: 'Name', exact: true })).toBeVisible({ timeout: 30_000 });

    await page.locator('[data-testid="language-switch"]').click();
    const chinese = page.locator('.ant-dropdown:visible').getByText('简体中文', { exact: true });
    await expect(chinese).toBeVisible();
    await Promise.all([page.waitForEvent('load'), chinese.click()]);
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.locator('.ant-layout-sider')).toContainText('系统管理');
    await expect(page.getByRole('columnheader', { name: '名称', exact: true })).toBeVisible({ timeout: 30_000 });

    // ── 4. 列表：数据行、分页与总数（接口 totalCount 对齐） ───────────────
    await page.goto('/Admin/User');
    const rows = page.locator(ROW);
    await expect(rows.first()).toBeVisible({ timeout: 30_000 });
    const listResponse = await page.request.get('/api/Admin/User?pageIndex=1&pageSize=20');
    expect(listResponse.ok()).toBeTruthy();
    const listBody = await listResponse.json();
    expect(listBody.data.length).toBeGreaterThan(0);
    // 首屏数据可能异步到达，等表格行数与接口返回一致
    await expect.poll(async () => rows.count(), { timeout: 15000 }).toBe(listBody.data.length);
    const rowCount = await rows.count();
    expect(Number(listBody.page.totalCount)).toBeGreaterThanOrEqual(rowCount);
    await expect(page.locator('.ant-pagination')).toBeVisible();
    await expect(page.locator('.ant-pagination-item-active')).toHaveText('1');

    // ── 5. 关键字搜索：请求带 q，结果数变为 0 ────────────────────────────
    const before = await search(page, name);
    expect(before.status).toBe(200);
    expect(before.rows).toBe(0);
    await expect(rows).toHaveCount(0);
    await expect(page.locator('nz-empty', { hasText: '暂无数据' })).toBeVisible();

    // ── 6. 新增（只填名称/性别两个必填项）→ 列表可查 ─────────────────────
    await page.getByRole('button', { name: /新增/ }).first().click();
    const modal = page.locator('.ant-modal').filter({ hasText: /新增/ }).first();
    await expect(modal).toBeVisible();
    await modal.locator('nz-form-item').filter({ hasText: '名称' }).first().locator('input').first().fill(name);
    const sexItem = modal.locator('nz-form-item').filter({ hasText: '性别' }).first();
    await sexItem.locator('nz-select').click();
    await page.locator('.ant-select-dropdown:visible').getByText('男', { exact: true }).click();
    const createResponsePromise = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith('/api/Admin/User'),
      { timeout: 20000 },
    );
    await modal.locator('.ant-modal-footer .ant-btn-primary').click();
    const createResponse = await createResponsePromise;
    expect(createResponse.status()).toBe(200);
    expect((await createResponse.json()).code).toBe(0);
    await expect(page.locator('.ant-message')).toContainText('新增成功');
    created = true;

    const after = await search(page, name);
    expect(after.status).toBe(200);
    expect(after.rows).toBe(1);
    await expect(page.locator(ROW, { hasText: name })).toHaveCount(1, { timeout: 15000 });

    // ── 7. 导出 CSV：真实 download + 文件名 ─────────────────────────────
    await page.getByRole('button', { name: /导出/ }).click();
    const exportItem = page.locator('.ant-dropdown:visible .ant-dropdown-menu-item').filter({ hasText: '导出 CSV' });
    await expect(exportItem).toBeVisible();
    const downloadPromise = page.waitForEvent('download', { timeout: 20000 });
    await exportItem.click();
    const download = await downloadPromise;
    expect(download.url()).toContain('format=Csv');
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.csv$/);

    // ── 8. 通知铃铛：真实 /Notify/Recent 响应，无数据时断言空态 ──────────
    const recentResponsePromise = page.waitForResponse((r) => r.url().includes('/Notify/Recent'), { timeout: 20000 });
    await page.locator('.bell button[aria-label="通知"]').click();
    const recentResponse = await recentResponsePromise;
    expect(recentResponse.status()).toBe(200);
    const recent = (await recentResponse.json()).data as unknown[];
    await expect(page.getByText('最近消息')).toBeVisible();
    if (recent.length > 0) await expect(page.locator('.bell-item').first()).toBeVisible();
    else await expect(page.getByText('暂无未读消息')).toBeVisible();

    // ── 9. 个人中心 / 安全中心 ───────────────────────────────────────────
    await page.goto('/profile');
    await expect(page.getByText('个人资料', { exact: false }).first()).toBeVisible({ timeout: 30_000 });
    await page.goto('/profile/security');
    await expect(page.getByText('修改密码', { exact: false }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('button', { name: '注销账号' })).toBeVisible();
  } finally {
    if (created) {
      const response = await page.request.delete(`/api/Admin/User?q=${encodeURIComponent(name)}`);
      expect(response.ok()).toBeTruthy();
    }
  }

  // ── 10. 退出登录 → 登录页；再访问 /Admin/User 被重定向登录 ───────────
  await page.locator('.user-trigger').click();
  await page.getByRole('listitem').filter({ hasText: '退出登录' }).click();
  await page.waitForURL(/\/login/, { timeout: 15000 });
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();

  await page.goto('/Admin/User');
  await page.waitForURL(/\/login\?redirect=/, { timeout: 15000 });
  await expect(page.getByRole('button', { name: '登录', exact: true })).toBeVisible();
});
