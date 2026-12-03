import { expect, request, test } from '@playwright/test';
import { apiLogin, login, setAiSwitch } from './helpers';

test.describe('AI 助手', () => {
  let restore: (() => Promise<void>) | undefined;

  test.beforeAll(async () => {
    // beforeAll 的 request fixture 不能复用到 afterAll，这里单独创建上下文
    const context = await request.newContext({ baseURL: 'http://localhost:7126' });
    const token = await apiLogin(context);
    const state = await setAiSwitch(context, token, true);
    restore = state.restore;
  });

  test.afterAll(async () => {
    await restore?.();
  });

  test('右下角悬浮球打开对话面板', async ({ page }) => {
    await login(page);
    const fab = page.locator('.ai-fab');
    await expect(fab).toBeVisible({ timeout: 20_000 });
    await fab.click();
    await expect(page.locator('.ai-panel')).toBeVisible();
    await expect(page.locator('.ai-panel')).toContainText('AI 助手');
    await expect(page.locator('.ai-welcome')).toContainText('分析当前列表数据');
  });

  test('SSE 流式渲染、工具调用与表单智能填充', async ({ page }) => {
    await login(page);
    // 模拟后端 SSE：文本增量 → 工具调用 → fill_form
    await page.route('**/Ai/AiChat', (route) => {
      const events = [
        { type: 'content_delta', content: '**分析完成**，已为你填表。' },
        { type: 'tool_call_start', toolCallId: 't1', name: 'get_data_context' },
        { type: 'tool_call_done', toolCallId: 't1', name: 'get_data_context' },
        { type: 'tool_call_done', toolCallId: 't2', name: 'fill_form', result: '{"kind":"fill_form","values":{"ShortText":"AI填写"}}' },
      ];
      route.fulfill({
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
        body: events.map((item) => `data: ${JSON.stringify(item)}\n\n`).join(''),
      });
    });

    await page.goto('/Test/TestField');
    await expect(page.locator('th', { hasText: '短文本' })).toBeVisible({ timeout: 30_000 });
    await page.locator('.ai-fab').click();
    await page.getByPlaceholder('输入问题，回车发送').fill('请分析并填表');
    await page.keyboard.press('Enter');

    await expect(page.locator('.ai-assistant-msg .ai-md')).toContainText('分析完成', { timeout: 20_000 });
    await expect(page.locator('.ai-tool-done', { hasText: 'get_data_context' })).toBeVisible();
    await expect(page.locator('.ant-modal-title')).toContainText('新增');
    await expect(page.getByPlaceholder('请输入短文本')).toHaveValue('AI填写');
  });
});
