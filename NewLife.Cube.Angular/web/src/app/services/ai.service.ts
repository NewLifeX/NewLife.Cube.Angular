import { Injectable } from '@angular/core';
import { mergeAiFillValues } from '../utils/ai';
import { ApiService } from './api.service';
import { I18nService } from './i18n.service';

/** AI 页面上下文：由列表页写入，AI 助手发送对话时读取 */
export interface AiPageContext {
  page: 'list' | 'form' | 'detail';
  mode: 'add' | 'edit';
  id: number | string;
  query: Record<string, unknown>;
}

/** AI 填表目标：返回值 false 表示当前页面无法接收 */
export type AiFillTarget = (values: Record<string, unknown>) => boolean | void;

@Injectable({ providedIn: 'root' })
export class AiService {
  /** 当前页面上下文（AI 助手读取最新值） */
  readonly pageContext: AiPageContext = { page: 'list', mode: 'add', id: 0, query: {} };

  private targets: AiFillTarget[] = [];
  private diagnoseController: AbortController | null = null;

  constructor(
    private api: ApiService,
    private i18n: I18nService,
  ) {}

  /** 更新页面上下文 */
  setPageContext(patch: Partial<AiPageContext>): void {
    Object.assign(this.pageContext, patch);
    if (patch.query) this.pageContext.query = { ...patch.query };
  }

  /** 重置为列表页默认上下文 */
  resetPageContext(): void {
    this.pageContext.page = 'list';
    this.pageContext.mode = 'add';
    this.pageContext.id = 0;
    this.pageContext.query = {};
  }

  /** 注册 AI 填表目标（后进先出：多层弹窗只填最上层），返回注销函数 */
  registerFillTarget(target: AiFillTarget): () => void {
    this.targets.push(target);
    return () => {
      const index = this.targets.indexOf(target);
      if (index >= 0) this.targets.splice(index, 1);
    };
  }

  /** 把 AI 生成的字段值应用到最上层表单 */
  applyFillValues(values: Record<string, unknown> | null | undefined): boolean {
    const target = this.targets[this.targets.length - 1];
    if (!target || !values || typeof values !== 'object') return false;
    return target(values) !== false;
  }

  /** 直接合并到模型（无表单接收时的兜底） */
  mergeInto(model: Record<string, unknown>, values: Record<string, unknown>): number {
    return mergeAiFillValues(model, values);
  }

  /**
   * AI 系统诊断（SSE）。管理员在开发模式工作台触发，逐段回传 Markdown。
   *
   * 端点 `/api/Admin/Index/AiDiagnose` 返回 `data: {"type":"meta|text|done","content":...}`。
   * 令牌仍走 Authorization 头（与普通请求一致），不使用 URL 传令牌。
   */
  async diagnose(
    handlers: {
      onMeta?: (meta: { model?: string; thinking?: boolean }) => void;
      onText: (chunk: string) => void;
      onDone?: () => void;
      onError?: (message: string) => void;
    },
  ): Promise<void> {
    this.diagnoseController?.abort();
    const controller = new AbortController();
    this.diagnoseController = controller;
    const token = this.api.api.tokenManager.getToken();
    const headers: Record<string, string> = { Accept: 'text/event-stream' };
    if (token) headers['Authorization'] = token;

    try {
      const response = await fetch('/api/Admin/Index/AiDiagnose', {
        method: 'GET',
        headers,
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!response.ok) {
        handlers.onError?.(response.status === 403 ? this.i18n.t('ai.errNoPermission') : this.i18n.t('ai.errDiagnoseHttp', response.status));
        return;
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('json')) {
        const body = (await response.json().catch(() => null)) as { code?: number; message?: string } | null;
        handlers.onError?.(body?.message || this.i18n.t('ai.errDiagnose'));
        return;
      }
      const reader = response.body?.getReader();
      if (!reader) {
        handlers.onError?.(this.i18n.t('ai.errNoStream'));
        return;
      }
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split(/\r?\n\r?\n/);
        buffer = parts.pop() ?? '';
        for (const block of parts) {
          for (const line of block.split(/\r?\n/)) {
            if (!line.startsWith('data:')) continue;
            const payload = line.slice(5).trim();
            if (!payload) continue;
            try {
              const event = JSON.parse(payload) as { type?: string; content?: string; model?: string; thinking?: boolean };
              if (event.type === 'meta') handlers.onMeta?.({ model: event.model, thinking: event.thinking });
              else if (event.type === 'text' && event.content) handlers.onText(event.content);
              else if (event.type === 'done') handlers.onDone?.();
            } catch {
              handlers.onText(payload);
            }
          }
        }
      }
      handlers.onDone?.();
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') return;
      handlers.onError?.(error instanceof Error ? error.message : this.i18n.t('ai.errCallFailed'));
    } finally {
      if (this.diagnoseController === controller) this.diagnoseController = null;
    }
  }

  /** 停止诊断 */
  abortDiagnose(): void {
    this.diagnoseController?.abort();
    this.diagnoseController = null;
  }
}
