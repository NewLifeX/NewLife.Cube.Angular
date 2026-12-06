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
  searchable: boolean;
  newWindow: boolean;
  permissions: Record<string, unknown>;
  pinYin: string;
  initials: string;
  children: MockMenu[];
  remark: string;
}

const LONG_NAME =
  '用户管理与登录安全设置中心以及组织架构维护和角色权限分配等超长菜单名称用于验证窄屏省略效果';
const LONG_REMARK =
  '维护系统用户、角色、组织归属、登录安全与联系方式等信息；本描述用于验证窄屏下页头右侧文本不会撑破页面布局，过长内容应省略显示并可悬浮查看完整说明。维护系统用户、角色、组织归属、登录安全与联系方式等信息；本段继续拉长以覆盖右侧省略号的真实场景。';

function menu(
  id: number,
  name: string,
  displayName: string,
  url: string,
  visible: boolean,
  remark: string,
  children: MockMenu[] = [],
): MockMenu {
  return {
    id,
    name,
    displayName,
    parentId: 0,
    url,
    icon: 'user',
    visible,
    searchable: true,
    newWindow: false,
    permissions: {},
    pinYin: '',
    initials: '',
    children,
    remark,
  };
}

const MENUS = [
  // 靠前的短路径和同名隐藏菜单用于验证：精确地址优先、同地址可见优先。
  menu(1, 'UserShort', '短路径', '/User', false, '不应显示'),
  menu(2, 'UserHidden', '隐藏用户', '/Admin/User', false, '隐藏备注'),
  menu(3, 'User', '用户管理', '/Admin/User', true, '系统用户与角色维护'),
  menu(4, 'Role', '角色管理', '/Admin/Role', true, '   '),
  menu(5, 'Cube', '系统设置', '/Admin/Cube', true, '单对象配置页'),
  menu(6, '   ', '   ', '/Admin/Blank', true, '名称纯空白'),
  menu(7, 'LongName', LONG_NAME, '/Admin/LongName', true, LONG_REMARK),
  menu(8, 'LongRemark', '长描述页', '/Admin/LongRemark', true, LONG_REMARK),
  // 分组节点只允许精确命中，不能把 /Admin/Group/Ghost 兜底显示为“分组菜单”。
  menu(9, 'Group', '分组菜单', '/Admin/Group', true, '分组备注', [
    menu(10, 'Leaf', '分组内页', '/Admin/Group/Leaf', true, '叶面描述'),
  ]),
];

function meta(path: string) {
  const leaf = path.split('/').filter(Boolean).pop() ?? 'List';
  if (leaf === 'Cube') {
    return {
      code: 0,
      data: {
        setting: {},
        entity: { name: 'Cube', displayName: '系统设置' },
        list: [],
        search: [],
        addForm: [],
        editForm: [{ name: 'Debug', displayName: '调试', typeName: 'Boolean' }],
        detail: [],
        toolbar: [],
      },
    };
  }
  return {
    code: 0,
    data: {
      setting: { enableAdd: false, enableSelect: false, enableToolbar: false },
      entity: { name: leaf, displayName: leaf },
      list: [
        { name: 'Id', displayName: '编号', typeName: 'Int32' },
        { name: 'Name', displayName: '名称', typeName: 'String' },
      ],
      search: [],
      addForm: [],
      editForm: [],
      detail: [],
      toolbar: [],
    },
  };
}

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
    if (method === 'GET' && path === '/Cube/MenuTree') {
      return json({ code: 0, data: MENUS });
    }
    if (method === 'POST' && path === '/Notify/StreamTicket') {
      return json({ code: 0, data: { ticket: '' } });
    }
    if (method === 'GET' && path === '/Notify/Incremental') {
      return json({ code: 0, data: [] });
    }
    if (method === 'GET' && path === '/Notify/Count') {
      return json({ code: 0, data: { count: 0 } });
    }
    if (method === 'GET' && path === '/Cube/GetAiConfig') {
      return json({ code: 0, data: { AISwitch: false, AIPrimaryColor: '', AISecondaryColor: '', MermaidUrl: '' } });
    }
    if (method === 'GET' && path === '/Cube/GetPageConfig') {
      return json({ code: 0, data: null });
    }

    if (path.startsWith('/api/Admin/')) {
      if (method === 'GET' && path.endsWith('/meta')) {
        return json(meta(path.slice(0, -'/meta'.length)));
      }
      if (method === 'GET' && path.endsWith('/charts')) {
        return json({ code: 0, data: [] });
      }
      if (method === 'GET') {
        if (path.endsWith('/Cube')) return json({ code: 0, data: {} });
        return json({ code: 0, data: [], page: { totalCount: 0, pageIndex: 0, pageSize: 20 } });
      }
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

test.describe('列表页头', () => {
  test.beforeEach(async ({ context, baseURL }) => {
    await context.addCookies([{ name: 'token', value: 'e2e-token', url: baseURL! }]);
  });

  test('菜单导航后显示菜单名与描述，无描述时不渲染右侧', async ({ page, baseURL }) => {
    const state: MockState = { unknown: [], pageErrors: [] };
    await installMocks(page, baseURL!, state);

    await page.goto('/Admin/Role');
    await expect(page.getByTestId('list-page-title')).toHaveText('角色管理');
    await expect(page.getByTestId('list-page-remark')).toHaveCount(0);

    await page.locator('.ant-layout-sider .ant-menu-item').filter({ hasText: /^用户管理$/ }).click();
    await page.waitForURL('**/Admin/User');
    await expect(page.getByTestId('list-page-title')).toHaveText('用户管理');
    await expect(page.getByTestId('list-page-remark')).toHaveText('系统用户与角色维护');

    await page.waitForTimeout(200);
    expectNoUnknown(state);
  });

  test('不存在、名称纯空白与配置页都不显示列表页头', async ({ page, baseURL }) => {
    const state: MockState = { unknown: [], pageErrors: [] };
    await installMocks(page, baseURL!, state);

    await page.goto('/Admin/Cube');
    await expect(page.locator('.ant-card-head-title')).toContainText('系统设置');
    await expect(page.getByTestId('list-page-header')).toHaveCount(0);

    await page.goto('/Admin/Nope');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible();
    await expect(page.getByTestId('list-page-header')).toHaveCount(0);

    await page.goto('/Admin/Blank');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible();
    await expect(page.getByTestId('list-page-header')).toHaveCount(0);

    await page.waitForTimeout(200);
    expectNoUnknown(state);
  });

  test('分组菜单不参与前缀兜底，叶面前缀与精确匹配仍生效', async ({ page, baseURL }) => {
    const state: MockState = { unknown: [], pageErrors: [] };
    await installMocks(page, baseURL!, state);

    await page.goto('/Admin/Group/Ghost');
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible();
    await expect(page.getByTestId('list-page-header')).toHaveCount(0);

    await page.goto('/Admin/Group');
    await expect(page.getByTestId('list-page-title')).toHaveText('分组菜单');

    await page.goto('/Admin/Group/Leaf');
    await expect(page.getByTestId('list-page-title')).toHaveText('分组内页');

    await page.goto('/Admin/Group/Leaf/Detail');
    await expect(page.getByTestId('list-page-title')).toHaveText('分组内页');

    await page.waitForTimeout(200);
    expectNoUnknown(state);
  });

  test('长描述在窄屏下省略且不撑破页面', async ({ page, baseURL }) => {
    const state: MockState = { unknown: [], pageErrors: [] };
    await installMocks(page, baseURL!, state);
    await page.setViewportSize({ width: 360, height: 800 });

    await page.goto('/Admin/LongRemark');
    await expect(page.getByTestId('list-page-header')).toBeVisible();
    await expect(page.getByTestId('list-page-title')).toHaveText('长描述页');
    await expect(page.getByTestId('list-page-remark')).toHaveText(LONG_REMARK);

    const metrics = await page.evaluate(() => {
      const header = document.querySelector('[data-testid="list-page-header"]') as HTMLElement;
      const remark = document.querySelector('[data-testid="list-page-remark"]') as HTMLElement;
      const remarkStyle = getComputedStyle(remark);
      return {
        headerRight: header.getBoundingClientRect().right,
        innerWidth: window.innerWidth,
        docScrollWidth: document.documentElement.scrollWidth,
        remarkOverflow: remarkStyle.textOverflow,
        remarkWhiteSpace: remarkStyle.whiteSpace,
        remarkClientWidth: remark.clientWidth,
        remarkScrollWidth: remark.scrollWidth,
      };
    });

    expect(metrics.headerRight).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.remarkOverflow).toBe('ellipsis');
    expect(metrics.remarkWhiteSpace).toBe('nowrap');
    expect(metrics.remarkScrollWidth).toBeGreaterThan(metrics.remarkClientWidth);

    await page.waitForTimeout(200);
    expectNoUnknown(state);
  });

  test('长菜单名在窄屏下省略且页头不横向溢出', async ({ page, baseURL }) => {
    const state: MockState = { unknown: [], pageErrors: [] };
    await installMocks(page, baseURL!, state);
    await page.setViewportSize({ width: 360, height: 800 });

    await page.goto('/Admin/LongName');
    await expect(page.getByTestId('list-page-header')).toBeVisible();
    await expect(page.getByTestId('list-page-title')).toHaveText(LONG_NAME);

    const metrics = await page.evaluate(() => {
      const header = document.querySelector('[data-testid="list-page-header"]') as HTMLElement;
      const title = document.querySelector('[data-testid="list-page-title"]') as HTMLElement;
      const titleStyle = getComputedStyle(title);
      return {
        headerRight: header.getBoundingClientRect().right,
        headerClientWidth: header.clientWidth,
        headerScrollWidth: header.scrollWidth,
        innerWidth: window.innerWidth,
        titleOverflow: titleStyle.textOverflow,
        titleWhiteSpace: titleStyle.whiteSpace,
        titleClientWidth: title.clientWidth,
        titleScrollWidth: title.scrollWidth,
      };
    });

    expect(metrics.headerRight).toBeLessThanOrEqual(metrics.innerWidth + 1);
    expect(metrics.headerScrollWidth).toBeLessThanOrEqual(metrics.headerClientWidth + 1);
    expect(metrics.titleOverflow).toBe('ellipsis');
    expect(metrics.titleWhiteSpace).toBe('nowrap');
    expect(metrics.titleScrollWidth).toBeGreaterThan(metrics.titleClientWidth);

    await page.waitForTimeout(200);
    expectNoUnknown(state);
  });
});
