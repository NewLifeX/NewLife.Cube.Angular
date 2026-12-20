/**
 * 服务器信息页（K-05）：真实菜单路由、概览、会话与缓存。
 */
import { expect, test } from '@playwright/test';
import { login } from './helpers';

test.describe('服务器信息', () => {
  test('展示概览、服务器变量、会话、缓存、模块与程序集', async ({ page }) => {
    await page.route('**/api/Admin/Index/**', async (route) => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      const json = (data: unknown) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ code: 0, data }) });
      if (path.endsWith('/Main')) {
        return json({
          applicationTitle: 'UserCenter',
          system: '/Admin/Index/Main',
          path: 'C:/X/NewLife.Cube.Angular',
          host: 'localhost:7126',
          local: '127.0.0.1:7126',
          remote: '127.0.0.1:50000',
          os: 'Windows 11',
          osVersion: '10.0',
          processor: 'Intel CPU',
          processorCount: 8,
          cpuRate: 0.25,
          temperature: 0,
          totalMemory: 8192,
          availableMemory: 4096,
          workingSet: 256,
          privateMemory: 128,
          gcMemory: 64,
          version: '.NET 10',
          runtimeVersion: '10.0.0',
          openTime: '01.02:03:04',
          serverTime: '2026-12-21 01:00:00',
          startedAt: '2026-12-20',
          gc: 'IsServerGC=False',
          machineUser: 'Stone/PC',
          machineProduct: 'Desktop',
          machineId: 'machine-id',
        });
      }
      if (path.endsWith('/ServerVarList')) {
        return json({ server: [{ name: 'Host', value: 'localhost:7126' }], request: [{ name: 'Path', value: '/Admin/Index/Main' }] });
      }
      if (path.endsWith('/SessionList')) {
        return json({ count: 1, items: [{ name: 'sid', value: '***' }], extra: [] });
      }
      if (path.endsWith('/CacheList')) return json({ count: 7 });
      if (path.endsWith('/ProcessList')) {
        return json([{ name: 'app.dll', version: '1.0', size: 2048, fileName: 'C:/app.dll' }]);
      }
      if (path.endsWith('/AssemblyList')) {
        return json([{ name: 'UserCenter', title: 'UserCenter', fileVersion: '1.0', version: '1.0', compileTime: '2026-12-20', location: 'C:/UserCenter.dll' }]);
      }
      return route.continue();
    });

    await login(page);
    await page.goto('/Admin/Index/Main');
    await expect(page.getByRole('heading', { name: '服务器信息' })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('nz-descriptions')).toContainText('UserCenter');
    await expect(page.locator('nz-descriptions')).toContainText('Windows 11');
    await expect(page.locator('nz-descriptions')).toContainText('25.0%');
    await expect(page.locator('nz-descriptions')).toContainText('8,192 MB');

    // 默认激活服务器变量
    await expect(page.locator('nz-tabs')).toContainText('Host');
    await page.locator('.ant-tabs-tab').filter({ hasText: '会话' }).click();
    await expect(page.locator('.ant-tabs-tabpane-active')).toContainText('sid');
    await page.locator('.ant-tabs-tab').filter({ hasText: '缓存' }).click();
    await expect(page.locator('.ant-tabs-tabpane-active')).toContainText('7');
    await page.locator('.ant-tabs-tab').filter({ hasText: '进程模块' }).click();
    await expect(page.locator('.ant-tabs-tabpane-active')).toContainText('app.dll');
    await page.locator('.ant-tabs-tab').filter({ hasText: '程序集' }).click();
    await expect(page.locator('.ant-tabs-tabpane-active')).toContainText('UserCenter');
  });
});
