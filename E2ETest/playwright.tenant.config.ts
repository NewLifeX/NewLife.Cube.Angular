import { defineConfig } from '@playwright/test';

/**
 * SPA-12 我的租户专用配置。
 *
 * 只运行全接口 mock 的 tenant-setting.spec.ts，绝不启动真实 .NET 后端。
 * E2E_MOCK_BASE_URL 必须显式传入，且只允许 http://localhost[:port] 或
 * http://127.0.0.1[:port]，拒绝其他协议、主机与凭据，避免误连真实环境。
 */
const rawBaseURL = process.env.E2E_MOCK_BASE_URL;
if (!rawBaseURL) {
  throw new Error('E2E_MOCK_BASE_URL is required; the tenant mock config never starts the real .NET backend.');
}

let mockURL: URL;
try {
  mockURL = new URL(rawBaseURL);
} catch {
  throw new Error(`E2E_MOCK_BASE_URL is not a valid URL: ${rawBaseURL}`);
}
if (mockURL.protocol !== 'http:') {
  throw new Error(`E2E_MOCK_BASE_URL must use http:, got ${mockURL.protocol}`);
}
if (mockURL.hostname !== 'localhost' && mockURL.hostname !== '127.0.0.1') {
  throw new Error(`E2E_MOCK_BASE_URL must target localhost or 127.0.0.1, got ${mockURL.hostname}`);
}
if (mockURL.username || mockURL.password) {
  throw new Error('E2E_MOCK_BASE_URL must not contain credentials.');
}

const baseURL = mockURL.origin;

export default defineConfig({
  testDir: './tests',
  testMatch: 'tenant-setting.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'zh-CN',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    viewport: { width: 1440, height: 900 },
  },
});
