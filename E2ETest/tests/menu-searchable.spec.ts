import { expect, test, type Page } from '@playwright/test';

interface MockState {
  unknown: string[];
  pageErrors: string[];
}

interface MockMenu {
  id: number;
  name: string;
  displayName: string;
  parentId: number;
  url: string;
  icon: string;
  visible: boolean;
  searchable?: boolean;
  newWindow: boolean;
  permissions: Record<string, unknown>;
  pinYin: string;
  initials: string;
  remark: string;
  children: MockMenu[];
}

function menu(
  id: number,
  name: string,
  displayName: string,
  url: string,
  visible: boolean,
  options: { searchable?: boolean; children?: MockMenu[] } = {},
): MockMenu {
  return {
    id,
    name,
    displayName,
    parentId: 0,
    url,
    icon: 'user',
    visible,
    newWindow: false,
    permissions: {},
    pinYin: '',
    initials: '',
    remark: '',
    children: [],
    ...options,
  };
}

const MENUS: MockMenu[] = [
  // 真实场景：租户成员菜单默认隐藏且显式不参与搜索。
  menu(1, 'TenantUser', '租户成员', '/Admin/TenantUser', false, { searchable: false }),
  // 隐藏菜单未标记 searchable 时沿用原行为，仍可搜索。
  menu(2, 'LegacyHidden', '未标记隐藏', '/Admin/LegacyHidden', false),
  // 可见菜单显式 searchable=false 同样不参与搜索。
  menu(3, 'VisibleDisabled', '显式禁搜', '/Admin/VisibleDisabled', true, { searchable: false }),
  // 对照组：普通菜单与隐藏但显式可搜的菜单。
  menu(4, 'User', '用户管理', '/Admin/User', true, { searchable: true }),
  menu(5, 'HiddenSearchable', '隐藏可搜', '/Admin/HiddenSearchable', false, { searchable: true }),
  // 父节点禁搜不应株连未标记的子菜单。
  menu(6, 'Group', '分组禁搜', '/Admin/Group', true, {
    searchable: false,
    children: [menu(7, 'Child', '可搜子页', '/Admin/Group/Child', true)],
  }),
  // 搜索弹窗的快捷入口也应遵守同一规则。
  menu(8, '~QuickHidden', '快捷隐藏', '/Admin/QuickHidden', false, { searchable: false }),
  menu(9, '~QuickKeep', '快捷保留', '/Admin/QuickKeep', false, { searchable: true }),
  menu(10, '~QuickLegacy', '快捷未标记', '/Admin/QuickLegacy', false),
];

async function installMocks(page: Page, baseURL: string, state: MockState) {
  const origin = new URL(baseURL).origin;
  page.on('pageerror', (error) => state.pageErrors.push(error.message));

  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) {
      state.unknown.push(request.url());
      return route.abort('failed');
    }

    const path = url.pathname;
    const method = request.method();
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (method === 'GET' && path === '/Cube/Site') {
      return json({ code: 0, data: { name: 'Cube', language: { current: 'zh-CN', options: [] }, features: {} } });
    }
    if (method === 'GET' && path === '/Auth/Info') {
      return json({
        code: 0,
        data: {
          id: 1,
          name: 'admin',
          displayName: '管理员',
          isSystemAdmin: true,
          permission: '',
          enableTenant: false,
          tenants: [],
        },
      });
    }
    if (method === 'GET' && path === '/Cube/MenuTree') return json({ code: 0, data: MENUS });
    if (method === 'POST' && path === '/Notify/StreamTicket') return json({ code: 0, data: { ticket: '' } });
    if (method === 'GET' && path === '/Notify/Incremental') return json({ code: 0, data: [] });
    if (method === 'GET' && path === '/Notify/Count') return json({ code: 0, data: { count: 0 } });
    if (method === 'GET' && path === '/Cube/GetAiConfig') {
      return json({ code: 0, data: { AISwitch: false, AIPrimaryColor: '', AISecondaryColor: '', MermaidUrl: '' } });
    }
    if (method === 'GET' && path === '/Cube/GetPageConfig') return json({ code: 0, data: null });

    if (path.startsWith('/api/Admin/')) {
      if (method === 'GET' && path.endsWith('/Dashboard')) {
        return json({ code: 0, data: { kpis: [], widgets: [], quickLinks: [], profile: null, sysInfo: {} } });
      }
      if (method === 'GET' && path.endsWith('/MonitorData')) return json({ code: 0, data: null });
      if (method === 'GET' && path.endsWith('/GetWidgetLayout')) return json({ code: 0, data: {} });
      if (method === 'GET') return json({ code: 0, data: [] });
      state.unknown.push(`${method} ${path}`);
      return route.abort('failed');
    }

    const type = request.resourceType();
    if (
      type === 'document' ||
      type === 'script' ||
      type === 'stylesheet' ||
      type === 'image' ||
      type === 'font' ||
      type === 'media' ||
      path.startsWith('/@') ||
      /\.[a-z0-9]+$/i.test(path)
    ) {
      return route.continue();
    }

    state.unknown.push(`${method} ${path}`);
    return route.abort('failed');
  });
}

function expectNoUnknown(state: MockState) {
  expect(state.pageErrors, `页面异常: ${state.pageErrors.join(' | ')}`).toEqual([]);
  expect(state.unknown, `未 mock 的请求: ${state.unknown.join(' | ')}`).toEqual([]);
}

test.describe('菜单搜索 searchable 排除', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'token', value: 'e2e-token', url: baseURL! }]);
  });

  test('显式 searchable=false 不出现，未标记隐藏菜单仍可搜索', async ({ page, baseURL }) => {
    const state: MockState = { unknown: [], pageErrors: [] };
    await installMocks(page, baseURL!, state);

    await page.goto('/home');
    await expect(page.locator('.ant-layout-sider')).toBeVisible();
    await page.keyboard.press('Control+k');

    const dialog = page.locator('.ant-modal:visible');
    await expect(dialog.getByText('搜索菜单', { exact: true })).toBeVisible();
    const input = dialog.getByPlaceholder('输入菜单名称、拼音或地址，回车跳转');
    const result = (text: string) => dialog.locator('.result .title', { hasText: text });

    await input.fill('租户成员');
    await expect(dialog.getByText('没有匹配的菜单', { exact: true })).toBeVisible();
    await expect(result('租户成员')).toHaveCount(0);

    await input.fill('显式禁搜');
    await expect(dialog.getByText('没有匹配的菜单', { exact: true })).toBeVisible();
    await expect(result('显式禁搜')).toHaveCount(0);

    await input.fill('隐藏可搜');
    await expect(result('隐藏可搜')).toHaveCount(1);

    await input.fill('未标记隐藏');
    await expect(result('未标记隐藏')).toHaveCount(1);

    await input.fill('可搜子页');
    await expect(result('可搜子页')).toHaveCount(1);

    await page.waitForTimeout(200);
    expectNoUnknown(state);
  });

  test('搜索弹窗快捷入口排除显式禁搜，保留未标记与显式可搜项', async ({ page, baseURL }) => {
    const state: MockState = { unknown: [], pageErrors: [] };
    await installMocks(page, baseURL!, state);

    await page.goto('/home');
    await expect(page.locator('.ant-layout-sider')).toBeVisible();
    await page.keyboard.press('Control+k');

    const dialog = page.locator('.ant-modal:visible');
    await expect(dialog.getByText('快捷入口', { exact: true })).toBeVisible();
    const quick = (text: string) => dialog.locator('.result .title', { hasText: text });

    await expect(quick('快捷隐藏')).toHaveCount(0);
    await expect(quick('快捷保留')).toHaveCount(1);
    await expect(quick('快捷未标记')).toHaveCount(1);

    await page.waitForTimeout(200);
    expectNoUnknown(state);
  });
});
