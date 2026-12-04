import { expect, test, type APIRequestContext } from '@playwright/test';
import { apiLogin, login } from './helpers';

/**
 * 列表 ItemType 与列宽（C-03）：
 * 文本 / 布尔 / 枚举 / 关联 / 日期时间 / 数值（右对齐千分位）/ 图片 / HTML /
 * 超链接与虚拟列 / 时长 / 列宽与横向滚动。
 */
const USER_PATH = '/Admin/User';

/** 列头文本 */
async function headers(page: import('@playwright/test').Page): Promise<string[]> {
  return (await page.locator('thead th').allInnerTexts()).map((text) => text.trim());
}

/** 按列头取单元格 */
async function cellByHeader(page: import('@playwright/test').Page, rowText: string, header: string) {
  const index = (await headers(page)).findIndex((text) => text === header);
  expect(index, `未找到列头 ${header}`).toBeGreaterThanOrEqual(0);
  return page.locator('tbody tr.ant-table-row').filter({ hasText: rowText }).first().locator('td').nth(index);
}

/** 用管理员令牌创建带大数值排序的角色，返回清理函数 */
async function createRoleWithSort(
  request: APIRequestContext,
  name: string,
  sort: number,
): Promise<{ id: number; remove: () => Promise<void> }> {
  const token = await apiLogin(request);
  const headers = { Authorization: `bearer ${token}` };
  const res = await request.post('/api/Admin/Role', { headers, data: { name, type: 2, enable: true, sort } });
  expect(res.ok(), '新增角色应成功').toBeTruthy();
  const body = await res.json();
  const id = body.data?.id as number;
  expect(id, '新增角色应返回主键').toBeGreaterThan(0);
  return {
    id,
    remove: async () => {
      const del = await request.delete(`/api/Admin/Role/${id}`, { headers });
      expect(del.ok(), '清理角色应成功').toBeTruthy();
    },
  };
}

test.describe('列表 ItemType', () => {
  test('用户列表：布尔、枚举、关联、日期、图片与时长按类型渲染', async ({ page }) => {
    await login(page);
    await page.goto(USER_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    // 关键字定位到内置管理员，避免演示库里其它数据干扰
    const search = page.locator('form.ant-form-inline').first();
    await search.getByPlaceholder('请输入关键字').fill('admin');
    await search.getByRole('button', { name: /搜索/ }).click();
    const row = page.locator('tbody tr.ant-table-row').filter({ hasText: '管理员' }).first();
    await expect(row).toBeVisible();

    // 文本：Name 列以 valueField=DisplayName 展示
    await expect(await cellByHeader(page, '管理员', '名称')).toContainText('管理员');
    // 枚举：性别字典值渲染为标签
    const sex = await cellByHeader(page, '管理员', '性别');
    await expect(sex.locator('nz-tag')).toBeVisible();
    await expect(sex).toHaveText(/未知|男|女/);
    // 关联：角色名
    await expect(await cellByHeader(page, '管理员', '角色')).toHaveText('管理员');
    // 布尔：勾/叉
    await expect(row.locator('td.cell-boolean').first()).toHaveText(/[✓✗]/);
    // 日期时间：yyyy-MM-dd HH:mm:ss
    await expect(await cellByHeader(page, '管理员', '最后登录')).toHaveText(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
    // 图片：头像缩略图
    const avatar = (await cellByHeader(page, '管理员', '头像')).locator('img.cell-image');
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute('src', /\/Sso\/Avatar\?id=1/);
    // 时长：hh:mm:ss 或 mm:ss
    await expect(await cellByHeader(page, '管理员', '在线时间')).toHaveText(/^\d+:\d{2}(:\d{2})?$/);
  });

  test('数值列右对齐并带千分位（新建角色 sort=1234567）', async ({ page, request }) => {
    const name = `e2e6-role-${Date.now()}`;
    const role = await createRoleWithSort(request, name, 1_234_567);
    try {
      await login(page);
      await page.goto('/Admin/Role');
      await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

      const search = page.locator('form.ant-form-inline').first();
      await search.getByPlaceholder('请输入关键字').fill(name);
      await search.getByRole('button', { name: /搜索/ }).click();

      const row = page.locator('tbody tr.ant-table-row').filter({ hasText: name });
      await expect(row).toHaveCount(1);
      const numberCell = row.locator('td.cell-number').first();
      await expect(numberCell).toHaveText('1,234,567');
      expect(await numberCell.evaluate((el) => getComputedStyle(el).textAlign)).toBe('right');
    } finally {
      await role.remove();
    }
  });

  test('超链接与虚拟列：访问规则解封链接、菜单落库值虚拟列', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/AccessRule');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    const row = page.locator('tbody tr.ant-table-row').first();
    const unblock = row.locator('td.cell-link a[href*="/api/Admin/AccessRule/Unblock"]');
    await expect(unblock).toBeVisible();
    await expect(unblock).toHaveAttribute('href', /\/api\/Admin\/AccessRule\/Unblock\?id=\d+/);

    // 虚拟列：菜单“落库值”来自服务端计算，不是实体字段
    await page.goto('/Admin/Menu');
    await expect(page.locator('th', { hasText: '落库值' })).toBeVisible({ timeout: 30_000 });
    const stored = page.locator('tbody td', { hasText: /系统管理|用户|部门/ }).first();
    await expect(stored).not.toBeEmpty();
  });

  test('HTML 单元格按富文本渲染（日志备注列）', async ({ page }) => {
    await login(page);
    await page.goto('/Admin/Log');
    await expect(page.locator('th', { hasText: '详细信息' })).toBeVisible({ timeout: 30_000 });

    const htmlCell = page.locator('tbody td.cell-html').first();
    await expect(htmlCell).toBeVisible();
    await expect(htmlCell).not.toBeEmpty();
    // 富文本内容不能带脚本/事件属性
    expect(await htmlCell.innerHTML()).not.toMatch(/<script|onerror=/i);
  });

  test('列宽生效且窄屏出现横向滚动', async ({ page }) => {
    await login(page);
    await page.setViewportSize({ width: 900, height: 800 });
    await page.goto(USER_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    // 主键列 80px、图片列 100px（resolveColumnWidth）
    const widths = await page.locator('colgroup col').evaluateAll((cols) =>
      cols.map((col) => (col as HTMLElement).style.width),
    );
    expect(widths).toContain('80px');
    expect(widths).toContain('100px');

    const scroller = page.locator('.ant-table-content').first();
    const metrics = await scroller.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
    expect(metrics.scroll, `表体应横向滚动：${JSON.stringify(metrics)}`).toBeGreaterThan(metrics.client + 20);
  });
});
