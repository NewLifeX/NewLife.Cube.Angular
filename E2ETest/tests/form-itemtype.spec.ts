import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

/**
 * 表单 ItemType 与校验（D-02/D-03/D-04 / 清单 §6.3）：
 * 文本/大文本/布尔/数字/日期/下拉/多选/密码/图片/HTML/地区/时长/Markdown，
 * 以及必填拦截与前端/后端 fieldErrors 定位到字段。
 */
function modal(page: Page) {
  return page.locator('.ant-modal').filter({ hasText: /新增|编辑/ }).first();
}

/** 弹窗内的表单行 */
function formItem(page: Page, label: string) {
  return modal(page).locator('nz-form-item').filter({ hasText: label }).first();
}

/** 打开新增弹窗 */
async function openAdd(page: Page, path: string, header: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator('th', { hasText: header })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: /新增/ }).first().click();
  await expect(modal(page)).toBeVisible();
  await expect(modal(page).locator('.ant-modal-title')).toContainText('新增');
}

test.describe('表单 ItemType', () => {
  test('用户新增表单覆盖全部控件，保存后字段值落库', async ({ page }) => {
    const name = `e2e6-form-${Date.now()}`;
    await login(page);
    try {
      await openAdd(page, '/Admin/User', '名称');

      // 必填标记
      await expect(modal(page).locator('label.ant-form-item-required', { hasText: '名称' })).toBeVisible();
      await expect(modal(page).locator('label.ant-form-item-required', { hasText: '性别' })).toBeVisible();

      // 文本
      await formItem(page, '名称').locator('input').first().fill(name);
      // 下拉（枚举单选）
      await formItem(page, '性别').locator('nz-select').click();
      await page.locator('.ant-select-dropdown:visible').getByText('男', { exact: true }).click();
      // 数字
      await formItem(page, '年龄').locator('nz-input-number input').fill('33');
      // 日期
      const birthday = formItem(page, '生日').locator('input').first();
      await birthday.click();
      await birthday.fill('1993-06-15');
      await page.keyboard.press('Enter');
      // 多选（数据源）
      await formItem(page, '角色组').locator('nz-select').click();
      await page.locator('.ant-select-dropdown:visible').getByText('高级用户', { exact: true }).click();
      // HTML 富文本
      await formItem(page, '备注').locator('textarea').fill('<b>E2E</b>备注');
      // 图片上传入口
      await expect(formItem(page, '头像').getByRole('button', { name: '上传图片' })).toBeVisible();
      // 地区级联（area4）
      const area = formItem(page, '地区');
      await expect(area.locator('nz-select')).toHaveCount(4);
      await area.locator('.ant-select').nth(0).click();
      await page.locator('.ant-select-dropdown:visible').getByText('北京', { exact: true }).click();
      await area.locator('.ant-select').nth(1).click();
      await page.locator('.ant-select-dropdown:visible').getByText('市辖区', { exact: true }).click();
      await area.locator('.ant-select').nth(2).click();
      await page.locator('.ant-select-dropdown:visible').getByText('东城', { exact: true }).click();
      await area.locator('.ant-select').nth(3).click();
      await page.locator('.ant-select-dropdown:visible').getByText('东华门', { exact: true }).click();
      // 布尔开关
      await expect(formItem(page, '启用').locator('nz-switch')).toBeVisible();

      await modal(page).locator('.ant-modal-footer .ant-btn-primary').click();
      await expect(page.locator('.ant-message')).toContainText('新增成功');

      // 落库校验（列表字段不含年龄/生日/地区，改查详情接口）
      const list = await page.request.get(`/api/Admin/User?q=${encodeURIComponent(name)}`);
      const listBody = await list.json();
      const row = (listBody.data as Record<string, unknown>[]).find((item) => item['name'] === name);
      expect(row, '新增用户应落库').toBeTruthy();
      const detailRes = await page.request.get(`/api/Admin/User/${row!['id']}`);
      expect(detailRes.ok()).toBeTruthy();
      const detail = (await detailRes.json()).data as Record<string, unknown>;
      expect(detail['sex']).toBe(1);
      // 年龄由服务端按生日计算，这里只验证数字控件提交成功
      expect(typeof detail['age']).toBe('number');
      expect(String(detail['birthday'])).toContain('1993-06-15');
      expect(detail['areaId']).toBe(110101001);
      expect(String(detail['remark'])).toContain('<b>E2E</b>');
      // 多选角色组在未指定主角色时会被合并为主角色（后端 Valid 规则）
      expect(String(detail['roleId'] ?? detail['roleIds'])).toContain('2');
    } finally {
      // 失败路径也清理测试账号，避免污染演示库
      await page.request.delete(`/api/Admin/User?q=${encodeURIComponent(name)}`).catch(() => undefined);
    }
  });

  test('空提交被必填校验拦截，逐字段给出提示', async ({ page }) => {
    await login(page);
    await openAdd(page, '/Admin/User', '名称');

    await modal(page).locator('.ant-modal-footer .ant-btn-primary').click();

    // 汇总提示 + 字段级提示，弹窗保持打开
    await expect(modal(page).locator('.ant-alert-error')).toContainText('不能为空');
    await expect(modal(page).locator('.field-error')).toHaveCount(2);
    await expect(modal(page).locator('nz-form-item', { hasText: '名称' }).locator('.field-error')).toContainText('名称');
    await expect(modal(page).locator('nz-form-item', { hasText: '性别' }).locator('.field-error')).toContainText('性别');
    await expect(modal(page)).toBeVisible();
  });

  test('后端 fieldErrors 定位到对应字段', async ({ page }) => {
    await login(page);
    await openAdd(page, '/Admin/User', '名称');

    await formItem(page, '名称').locator('input').first().fill('e2e6-field-error');
    await formItem(page, '性别').locator('nz-select').click();
    await page.locator('.ant-select-dropdown:visible').getByText('男', { exact: true }).click();

    // 模拟服务端返回字段级错误（契约：{ code, message, fieldErrors:[{ field, message }] }）
    await page.route('**/api/Admin/User', async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: -2,
          message: '校验失败',
          fieldErrors: [{ field: 'Name', message: '名称已存在（服务端）' }],
        }),
      });
    });

    await modal(page).locator('.ant-modal-footer .ant-btn-primary').click();
    await expect(modal(page).locator('nz-form-item', { hasText: '名称' }).locator('.field-error')).toContainText('名称已存在（服务端）');
    await expect(modal(page).locator('.ant-alert-error')).toContainText('校验失败');
    await expect(modal(page)).toBeVisible();
    await page.unroute('**/api/Admin/User');
  });

  test('大文本 / 时长 / 密码 / Markdown 控件按实体元数据渲染', async ({ page }) => {
    await login(page);

    // 大文本（textarea）
    await openAdd(page, '/Admin/Parameter', '名称');
    await expect(formItem(page, '长数值').locator('textarea')).toBeVisible();

    // 时长（时/分/秒）
    await openAdd(page, '/Admin/AccessRule', '名称');
    const span = formItem(page, '限流时间');
    await expect(span.locator('nz-input-number')).toHaveCount(3);
    await expect(span.locator('input').nth(0)).toBeVisible();

    // 密码框不回显明文
    await openAdd(page, '/Admin/MailConfig', '名称');
    await expect(modal(page).locator('input[type="password"]').first()).toBeVisible();

    // Markdown 编辑 + 预览渲染
    await openAdd(page, '/Admin/Role', '名称');
    const remark = formItem(page, '备注');
    await remark.locator('textarea').fill('**加粗**');
    await remark.getByRole('button', { name: '预览' }).click();
    await expect(remark.locator('.rich-preview strong')).toContainText('加粗');
  });
});
