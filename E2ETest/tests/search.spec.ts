import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/**
 * 搜索区控件（C-02 / 清单 §6.3）：布尔、枚举单选、数据源单选/多选、
 * 关键字、日期区间、地区级联、数值区间与 LOV。
 *
 * 薄宿主没有“数值区间”“单数据源”“LOV”字段，后三者通过拦截 /meta 追加字段验证，
 * 选项与查询仍走真实后端（LOV 选项来自 /Cube/Lookup）。
 */
const LIST_PATH = '/Admin/User';
const API_LIST = '/api/Admin/User';

/** 搜索卡片 */
function searchCard(page: Page) {
  return page.locator('form.ant-form-inline').first();
}

/** 表单行 */
function formItem(page: Page, label: string) {
  return searchCard(page).locator('nz-form-item').filter({ hasText: label }).first();
}

/** 记录列表查询请求（搜索后按唯一参数断言） */
function trackListRequests(page: Page): string[] {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'GET' && request.url().includes(`${API_LIST}?`)) urls.push(request.url());
  });
  return urls;
}

/** 拦截 /meta 追加搜索字段 */
async function gotoWithExtraSearchFields(page: Page, extra: Record<string, unknown>[]): Promise<void> {
  await page.route('**/api/Admin/User/meta', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.data.search = [...(body.data.search ?? []), ...extra];
    await route.fulfill({ response, json: body });
  });
  await page.goto(LIST_PATH);
  await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });
}

test.describe('搜索区控件', () => {
  test('布尔单选（在线）与关键字模糊搜索把条件传给列表接口', async ({ page }) => {
    await login(page);
    const urls = trackListRequests(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    const online = formItem(page, '在线');
    await online.getByText('是', { exact: true }).click();
    await searchCard(page).getByPlaceholder('请输入关键字').fill('admin');
    await searchCard(page).getByRole('button', { name: /搜索/ }).click();

    await expect.poll(() => urls.find((url) => url.includes('Online=true') && url.includes('q=admin'))).toBeTruthy();
    const rows = page.locator('tbody tr.ant-table-row');
    await expect(rows).toHaveCount(1);
    // Name 字段以 valueField=DisplayName 显示
    await expect(rows.first()).toContainText('管理员');

    // 重置后条件清空，回到全量第一页
    const before = urls.length;
    await searchCard(page).getByRole('button', { name: '重置' }).click();
    await expect.poll(() => urls.length).toBeGreaterThan(before);
    const reset = urls[urls.length - 1];
    expect(reset).not.toContain('Online=');
    expect(reset).not.toContain('q=admin');
    await expect(rows.first()).toBeVisible();
  });

  test('枚举单选（性别）走字典值查询，结果为空的组合展示空状态', async ({ page }) => {
    await login(page);
    const urls = trackListRequests(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await formItem(page, '性别').locator('nz-select').click();
    await page.locator('.ant-select-dropdown:visible').getByText('男', { exact: true }).click();
    await searchCard(page).getByPlaceholder('请输入关键字').fill(`no-such-${Date.now()}`);
    await searchCard(page).getByRole('button', { name: /搜索/ }).click();

    await expect.poll(() => urls.find((url) => url.includes('Sex=1'))).toBeTruthy();
    await expect(page.locator('nz-empty', { hasText: '暂无数据' })).toBeVisible();
  });

  test('数据源多选（角色/部门）序列化到查询串', async ({ page }) => {
    await login(page);
    const urls = trackListRequests(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await formItem(page, '角色').locator('nz-select').click();
    await page.locator('.ant-select-dropdown:visible').getByText('管理员', { exact: true }).click();
    await formItem(page, '部门').locator('nz-select').click();
    await page.locator('.ant-select-dropdown:visible').getByText('技术部', { exact: true }).click();
    await searchCard(page).getByRole('button', { name: /搜索/ }).click();

    await expect.poll(() => urls.find((url) => url.includes('RoleId') && url.includes('DepartmentId'))).toBeTruthy();
    const hit = urls.find((url) => url.includes('RoleId') && url.includes('DepartmentId'))!;
    expect(hit).toContain('RoleId=1');
    expect(hit).toContain('DepartmentId=3');
    // 管理员没有部门，组合过滤后为空，证明条件真实生效
    await expect(page.locator('nz-empty', { hasText: '暂无数据' })).toBeVisible();
  });

  test('日期区间（更新时间）选择起止日期后透传 dtStart/dtEnd', async ({ page }) => {
    await login(page);
    const urls = trackListRequests(page);
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await searchCard(page).getByRole('button', { name: '展开更多' }).click();
    const start = searchCard(page).getByPlaceholder('请选择更新时间', { exact: true });
    await start.click();
    await start.fill('2020-01-01 00:00:00');
    await page.keyboard.press('Enter');
    const end = searchCard(page).getByPlaceholder('请选择更新时间（止）');
    await end.click();
    await end.fill('2030-01-01 23:59:59');
    await page.keyboard.press('Enter');
    await searchCard(page).getByRole('button', { name: /搜索/ }).click();

    await expect.poll(() => urls.find((url) => url.includes('dtStart') && url.includes('dtEnd'))).toBeTruthy();
    const hit = urls.find((url) => url.includes('dtStart') && url.includes('dtEnd'))!;
    const params = new URL(hit).searchParams;
    expect(new Date(params.get('dtStart')!).getFullYear()).toBe(2020);
    expect(new Date(params.get('dtEnd')!).getFullYear()).toBe(2030);
  });

  test('地区级联（省/市/区）逐级加载并把 AreaId 传给接口', async ({ page }) => {
    await login(page);
    const urls = trackListRequests(page);
    const areaRequest = page.waitForRequest((request) => request.url().includes('/Cube/AreaChilds?id=110000'));
    await page.goto(LIST_PATH);
    await expect(page.locator('th', { hasText: '名称' })).toBeVisible({ timeout: 30_000 });

    await searchCard(page).getByRole('button', { name: '展开更多' }).click();
    const area = formItem(page, '地区');
    // area3 一次渲染省/市/区三级级联，下级在上级选定后填充
    await expect(area.locator('nz-select')).toHaveCount(3);
    await area.locator('.ant-select').first().click();
    await page.locator('.ant-select-dropdown:visible').getByText('北京', { exact: true }).click();
    await areaRequest;

    await area.locator('.ant-select').nth(1).click();
    await page.locator('.ant-select-dropdown:visible').getByText('市辖区', { exact: true }).click();
    await area.locator('.ant-select').nth(2).click();
    await page.locator('.ant-select-dropdown:visible').getByText('东城', { exact: true }).click();
    await searchCard(page).getByRole('button', { name: /搜索/ }).click();

    await expect.poll(() => urls.find((url) => url.includes('AreaId=110101'))).toBeTruthy();
  });

  test('数值区间、单数据源与 LOV：控件渲染并透传条件（meta 追加字段）', async ({ page }) => {
    await login(page);
    const urls = trackListRequests(page);
    await gotoWithExtraSearchFields(page, [
      { kind: 'range', name: 'AgeStart', end: 'AgeEnd', field: 'Age', displayName: '年龄', typeName: 'Int32' },
      {
        name: 'DepartmentIdSingle',
        displayName: '部门单选',
        typeName: 'Int32',
        itemType: 'singleSelect',
        dataSource: { '1': '总公司', '3': '技术部' },
      },
      {
        name: 'RoleType',
        displayName: '角色类型',
        typeName: 'Int32',
        itemType: 'singleSelect',
        lovCode: 'Enum.XCode.Membership.RoleTypes',
      },
    ]);

    await searchCard(page).getByRole('button', { name: '展开更多' }).click();

    // 数值区间：两个数字输入框
    const age = formItem(page, '年龄');
    await expect(age.locator('nz-input-number')).toHaveCount(2);
    await age.locator('nz-input-number input').nth(0).fill('18');
    await age.locator('nz-input-number input').nth(1).fill('60');

    // 数据源单选
    await formItem(page, '部门单选').locator('nz-select').click();
    await page.locator('.ant-select-dropdown:visible').getByText('技术部', { exact: true }).click();

    // LOV：真实后端 /Cube/Lookup 返回枚举选项
    await formItem(page, '角色类型').locator('nz-select').click();
    const lovDropdown = page.locator('.ant-select-dropdown:visible');
    await expect(lovDropdown.getByText('系统', { exact: true })).toBeVisible();
    await expect(lovDropdown.getByText('普通', { exact: true })).toBeVisible();
    await lovDropdown.getByText('普通', { exact: true }).click();

    await searchCard(page).getByRole('button', { name: /搜索/ }).click();

    await expect
      .poll(() => urls.find((url) => url.includes('AgeStart=18') && url.includes('AgeEnd=60')))
      .toBeTruthy();
    const hit = urls.find((url) => url.includes('AgeStart=18') && url.includes('AgeEnd=60'))!;
    expect(hit).toContain('DepartmentIdSingle=3');
    expect(hit).toContain('RoleType=2');
  });
});
