import {
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  ChangeDetectionStrategy
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { Router, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ApiService } from '../services/api.service';
import { I18nService } from '../services/i18n.service';
import { AiService } from '../services/ai.service';
import { renderMarkdown } from '../utils/markdown';
import { renderMermaidBlocks } from '../utils/mermaid';
import { sanitizeHtml } from '../utils/sanitize';
import {
  encodeAiQuery,
  loadAiSessionId,
  parseAiTarget,
  parseSseChunk,
  resetAiSessionId,
  serializeAiResult,
  type AiSseEvent,
} from '../utils/ai';
import { languageHeaders, tenantHeaders } from '../utils/auth';
import { TranslatePipe } from '../utils/translate.pipe';

/** 面板消息 */
interface AiMessage {
  id: number;
  type: 'user' | 'assistant';
  text?: string;
  html?: SafeHtml;
}

/** 工具调用卡片 */
interface ToolCard {
  id: string;
  name: string;
  status: 'start' | 'done' | 'error';
}

/** 后端 fill_form 工具结果 */
interface AiFillResult {
  kind?: string;
  values?: Record<string, unknown>;
}

/**
 * 魔方 AI 助手（Angular 版）悬浮窗。
 *
 * 协议与 Cube.Vue 的 AiAssistant.vue 一致：
 * POST /Ai/AiChat（body 携带 area/controller）→ SSE；
 * 事件 content_delta / tool_call_start / tool_call_done / tool_call_error / run_js / error。
 */
@Component({
  selector: 'app-ai-assistant',
  standalone: true,
  imports: [FormsModule, NzButtonModule, NzInputModule, NzCheckboxModule, NzTooltipModule,
    TranslatePipe,
  ],
  template: `
    @if (enabled) {
      <div class="ai-assistant" [class.panel-open]="visible" [style.--ai-primary]="primaryColor" [style.--ai-secondary]="secondaryColor">
        @if (!visible) {
          <button class="ai-fab" type="button" [title]="'ai.title' | t" (click)="togglePanel()">
            <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
              <g fill="#2ecc71">
                <circle cx="12" cy="7" r="4.6" />
                <circle cx="17" cy="12" r="4.6" />
                <circle cx="12" cy="17" r="4.6" />
                <circle cx="7" cy="12" r="4.6" />
              </g>
              <circle cx="12" cy="12" r="2.6" fill="#ffffff" />
            </svg>
          </button>
        }

        @if (visible) {
          <div class="ai-panel" [class.maximized]="maximized">
            <div class="ai-panel-header">
              <span class="ai-title">{{ 'ai.title' | t }}</span>
              <div class="ai-actions">
                <button nz-button nzType="text" nzSize="small" [nz-tooltip]="maximized ? ('ai.restore' | t) : ('ai.maximize' | t)" (click)="toggleMaximize()">
                  {{ maximized ? '🗗' : '⛶' }}
                </button>
                <button nz-button nzType="text" nzSize="small" [nz-tooltip]="'ai.clear' | t" (click)="clear()">🗑</button>
                <button nz-button nzType="text" nzSize="small" [nz-tooltip]="'ai.collapse' | t" (click)="togglePanel()">✕</button>
              </div>
            </div>
            <div class="ai-context" [nz-tooltip]="contextLabel">{{ contextLabel }}</div>

            <div class="ai-messages" #msgBox>
              @if (!messages.length) {
                <div class="ai-welcome">
                  <p>{{ 'ai.greeting' | t }}</p>
                  <div class="ai-quick">
                    <button nz-button nzSize="small" nzShape="round" (click)="quick(i18n.t('ai.promptAnalyze'))">📊 {{ 'ai.quickAnalyze' | t }}</button>
                    <button nz-button nzSize="small" nzShape="round" (click)="quick(i18n.t('ai.promptFill'))">📝 {{ 'ai.quickFill' | t }}</button>
                    <button nz-button nzSize="small" nzShape="round" (click)="quick(i18n.t('ai.promptDiagnose'))">🩺 {{ 'ai.quickDiagnose' | t }}</button>
                  </div>
                </div>
              }

              @for (m of messages; track m.id) {
                @if (m.type === 'user') {
                  <div class="ai-msg ai-user"><div class="ai-bubble">{{ m.text }}</div></div>
                } @else {
                  <div class="ai-msg ai-assistant-msg"><div class="ai-bubble ai-md" [innerHTML]="m.html"></div></div>
                }
              }

              @for (card of toolCards; track card.id) {
                <div class="ai-tool" [class.ai-tool-done]="card.status === 'done'" [class.ai-tool-error]="card.status === 'error'">
                  @if (card.status === 'start') {
                    <span>🔧 {{ 'ai.calling' | t }} <b>{{ card.name }}</b>...</span>
                  } @else if (card.status === 'done') {
                    <span>✅ <b>{{ card.name }}</b>{{ 'home.done' | t }}</span>
                  } @else {
                    <span>❌ <b>{{ card.name }}</b>{{ 'import.failed' | t }}</span>
                  }
                </div>
              }
            </div>

            <div class="ai-panel-footer">
              <label nz-checkbox [(ngModel)]="think" name="aiThink" [nz-tooltip]="'ai.deepThinkHint' | t">{{ 'ai.deepThink' | t }}</label>
              <div class="ai-input-row">
                <input
                  nz-input
                  [(ngModel)]="input"
                  name="aiInput"
                  [placeholder]="'ai.placeholder' | t"
                  (keydown.enter)="send()" />
                <button nz-button nzType="primary" [nzLoading]="streaming" (click)="send()">{{ 'ai.send' | t }}</button>
              </div>
            </div>
          </div>
        }
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .ai-assistant {
        position: fixed;
        right: 24px;
        bottom: 24px;
        z-index: 1200;
      }
      .ai-context {
        padding: 2px 12px 6px;
        font-size: 11px;
        color: var(--text-3);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        border-bottom: 1px solid var(--border);
      }
      .ai-fab {
        width: 52px;
        height: 52px;
        border: none;
        border-radius: 50%;
        background: linear-gradient(135deg, var(--ai-primary, #2ecc71) 0%, var(--ai-secondary, #1e8e3e) 100%);        box-shadow: 0 4px 14px rgba(46, 204, 113, 0.45);
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: transform 0.2s;
      }
      .ai-fab:hover {
        transform: scale(1.08);
      }
      .ai-panel {
        position: fixed;
        right: 24px;
        bottom: 24px;
        width: 460px;
        height: 70vh;
        min-height: 420px;
        display: flex;
        flex-direction: column;
        background: var(--cube-panel-bg, #fff);
        border-radius: 12px;
        box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2);
        overflow: hidden;
      }
      .ai-panel.maximized {
        left: 20px;
        top: 20px;
        right: 20px;
        bottom: 20px;
        width: auto;
        height: auto;
      }
      .ai-panel-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        color: #fff;
        font-weight: 600;
        background: linear-gradient(135deg, var(--ai-primary, #2ecc71) 0%, var(--ai-secondary, #1e8e3e) 100%);
      }
      .ai-actions {
        display: flex;
        gap: 2px;
      }
      .ai-actions :is(button, .ant-btn) {
        color: #fff;
      }
      .ai-messages {
        flex: 1;
        overflow-y: auto;
        padding: 14px;
      }
      .ai-welcome {
        font-size: 13px;
        color: var(--cube-text-secondary);
      }
      .ai-quick {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .ai-msg {
        display: flex;
        margin-bottom: 10px;
      }
      .ai-bubble {
        width: 100%;
        padding: 8px 12px;
        border-radius: 10px;
        font-size: 13px;
        line-height: 1.6;
        word-break: break-word;
        white-space: pre-wrap;
      }
      .ai-user .ai-bubble {
        background: rgba(22, 119, 255, 0.1);
      }
      .ai-assistant-msg .ai-bubble {
        background: rgba(127, 127, 127, 0.1);
        white-space: normal;
      }
      .ai-tool {
        margin-bottom: 8px;
        padding: 6px 10px;
        border-radius: 6px;
        font-size: 12px;
        background: rgba(250, 173, 20, 0.12);
        color: var(--cube-text);
      }
      .ai-tool-done {
        background: rgba(82, 196, 26, 0.12);
      }
      .ai-tool-error {
        background: rgba(255, 77, 79, 0.12);
      }
      .ai-panel-footer {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 10px 12px;
        border-top: 1px solid var(--cube-border);
      }
      .ai-input-row {
        display: flex;
        gap: 8px;
      }
    `,
  ],
})
export class AiAssistantComponent implements OnInit, OnDestroy {
  @ViewChild('msgBox') msgBox?: ElementRef<HTMLDivElement>;

  enabled = false;
  visible = false;
  maximized = false;
  think = false;
  input = '';
  streaming = false;
  primaryColor = '#2ecc71';
  secondaryColor = '#1e8e3e';
  /** Mermaid 脚本地址（/Cube/GetAiConfig 下发，空值回退公共 CDN） */
  mermaidUrl = '';

  messages: AiMessage[] = [];
  toolCards: ToolCard[] = [];

  private seq = 0;
  private sessionId = '';
  private pageKey = '';
  private routerSub?: Subscription;

  constructor(
    private api: ApiService,
    private ai: AiService,
    private router: Router,
    private message: NzMessageService,
    private sanitizer: DomSanitizer,
    private cdr: ChangeDetectorRef,
    public i18n: I18nService,
  ) {}

  ngOnInit() {
    this.maximized = localStorage.getItem('cube-ai-maximized') === '1';
    this.syncPage();
    this.routerSub = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.syncPage();
    });
    void this.loadConfig();
  }

  /** 页面上下文 chip：当前路径 + 列表/表单/详情 */
  get contextLabel(): string {
    const ctx = this.ai.pageContext;
    const kind =
      ctx.page === 'form'
        ? this.i18n.t(ctx.mode === 'edit' ? 'ai.ctxFormEdit' : 'ai.ctxFormAdd')
        : ctx.page === 'detail'
          ? this.i18n.t('ai.ctxDetail')
          : this.i18n.t('ai.ctxList');
    return `${this.pageKey || location.pathname} · ${kind}`;
  }

  ngOnDestroy() {
    this.routerSub?.unsubscribe();
  }

  private syncPage() {
    const path = location.pathname || '/';
    if (path === this.pageKey) return;
    this.pageKey = path;
    this.sessionId = loadAiSessionId(path);
  }

  private async loadConfig() {
    try {
      const resp = await fetch('/Cube/GetAiConfig', { headers: this.buildHeaders(false) });
      if (!resp.ok) return;
      const json = await resp.json();
      const data = (json?.data ?? {}) as Record<string, unknown>;
      this.enabled = this.readBool(data, 'AISwitch');
      this.primaryColor = String(this.readValue(data, 'AIPrimaryColor') || this.primaryColor);
      this.secondaryColor = String(this.readValue(data, 'AISecondaryColor') || this.secondaryColor);
      this.mermaidUrl = String(this.readValue(data, 'MermaidUrl') || '');
      this.cdr.detectChanges();
    } catch {
      // 配置获取失败时不显示浮窗
    }
  }

  private readValue(data: Record<string, unknown>, name: string): unknown {
    if (data[name] !== undefined) return data[name];
    const lower = name.toLowerCase();
    for (const key of Object.keys(data)) {
      if (key.toLowerCase() === lower) return data[key];
    }
    return undefined;
  }

  private readBool(data: Record<string, unknown>, name: string): boolean {
    const value = this.readValue(data, name);
    return value === true || value === 1 || value === 'true' || value === '1';
  }

  private buildHeaders(json: boolean): Record<string, string> {
    const headers: Record<string, string> = { ...languageHeaders(), ...tenantHeaders() };
    if (!headers['Accept-Language']) headers['Accept-Language'] = navigator.language || 'zh-CN';
    const token = this.api.api.tokenManager.getToken();
    if (token) headers['Authorization'] = `bearer ${token}`;
    if (json) headers['Content-Type'] = 'application/json';
    return headers;
  }

  togglePanel() {
    this.visible = !this.visible;
    if (this.visible) this.scrollBottom();
  }

  toggleMaximize() {
    this.maximized = !this.maximized;
    localStorage.setItem('cube-ai-maximized', this.maximized ? '1' : '0');
  }

  clear() {
    this.messages = [];
    this.toolCards = [];
    this.sessionId = resetAiSessionId(this.pageKey);
  }

  quick(prompt: string) {
    this.input = prompt;
    void this.send();
  }

  private scrollBottom() {
    setTimeout(() => {
      const el = this.msgBox?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 30);
  }

  /** 流式结束后再渲染 Mermaid，避免逐字重绘图表 */
  private scheduleMermaid() {
    setTimeout(() => {
      const el = this.msgBox?.nativeElement;
      if (el) void renderMermaidBlocks(el, this.mermaidUrl);
    }, 0);
  }

  private appendUser(text: string) {
    this.messages = [...this.messages, { id: ++this.seq, type: 'user', text }];
  }

  private appendAssistant(text: string): AiMessage {
    const item: AiMessage = { id: ++this.seq, type: 'assistant', text, html: this.render(text) };
    this.messages = [...this.messages, item];
    return item;
  }

  private updateAssistant(item: AiMessage, text: string) {
    item.text = text;
    item.html = this.render(text);
    this.messages = [...this.messages];
  }

  private render(text: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(sanitizeHtml(renderMarkdown(text)));
  }

  async send() {
    if (this.streaming) return;
    const text = this.input.trim();
    if (!text) return;
    this.input = '';
    this.streaming = true;
    this.appendUser(text);
    const assistant = this.appendAssistant('');
    this.scrollBottom();

    this.cdr.detectChanges();

    const target = parseAiTarget(location.pathname);
    const ctx = this.ai.pageContext;
    try {
      const resp = await fetch('/Ai/AiChat', {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({
          sessionId: this.sessionId,
          message: text,
          page: ctx.page,
          mode: ctx.mode,
          id: ctx.id || 0,
          query: encodeAiQuery(ctx.query),
          area: target.area,
          controller: target.controller,
          url: location.pathname,
          think: this.think,
        }),
      });
      if (!resp.ok) {
        let msg = 'HTTP ' + resp.status;
        try {
          const data = await resp.json();
          if (data?.message) msg = data.message;
        } catch {
          /* ignore */
        }
        throw new Error(msg);
      }
      if (!resp.body) throw new Error(this.i18n.t('ai.errEmptyResponse'));

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let full = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const parsed = parseSseChunk(buffer, decoder.decode(value, { stream: true }));
        buffer = parsed.buffer;
        for (const event of parsed.events) {
          full = this.handleEvent(event, assistant, full);
        }
      }
    } catch (error) {
      const textError = error instanceof Error ? error.message : String(error);
      this.updateAssistant(assistant, this.i18n.t('ai.warnRetry', textError));
    } finally {
      this.toolCards = this.toolCards.map((card) =>
        card.status === 'start' ? { ...card, status: 'error' as const, name: this.i18n.t('ai.interrupted', card.name) } : card,
      );
      this.streaming = false;
      this.scrollBottom();
      try {
        this.cdr.detectChanges();
      } catch {
        /* 组件已销毁 */
      }
      this.scheduleMermaid();
    }
  }

  private handleEvent(event: AiSseEvent, assistant: AiMessage, current: string): string {
    let full = current;
    switch (event.type) {
      case 'content_delta':
        full += event.content || '';
        this.updateAssistant(assistant, full);
        break;
      case 'tool_call_start':
        this.handleTool('start', event);
        break;
      case 'tool_call_done':
        this.handleTool('done', event);
        break;
      case 'tool_call_error':
        this.handleTool('error', event);
        break;
      case 'run_js':
        void this.handleRunJs(event);
        break;
      case 'error':
        this.updateAssistant(assistant, `⚠️ ${event.message || this.i18n.t('ai.errCallFailed')}`);
        break;
      default:
        break;
    }
    this.scrollBottom();
    try {
      this.cdr.detectChanges();
    } catch {
      /* 组件已销毁 */
    }
    return full;
  }

  private handleTool(status: 'start' | 'done' | 'error', event: AiSseEvent) {
    const id = event.toolCallId || '';
    const name = event.name || '';
    let card = this.toolCards.find((item) => item.id === id);
    if (!card) {
      card = { id, name, status: 'start' };
      this.toolCards = [...this.toolCards, card];
    }
    card.name = name || card.name;
    card.status = status;

    if (status === 'done' && name === 'fill_form' && event.result) {
      try {
        const payload = JSON.parse(event.result) as AiFillResult;
        if (payload?.kind === 'fill_form' && payload.values) {
          if (this.ai.applyFillValues(payload.values)) {
            const names = Object.keys(payload.values).join(', ');
            this.message.success(this.i18n.t('ai.msgPrefilled', Object.keys(payload.values).length, names));
          }
        }
      } catch {
        /* 结果不是 JSON 时忽略 */
      }
    }
  }

  private async handleRunJs(event: AiSseEvent) {
    const checkpointId = String(event.checkpointId ?? '');
    const script = String(event.script ?? '');
    let result: string;
    try {
      const fn = new Function(script);
      const value = fn();
      result = JSON.stringify({ ok: true, value: serializeAiResult(value) });
    } catch (error) {
      result = JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
    if (result.length > 8192) result = result.substring(0, 8192);
    try {
      await fetch('/Ai/OperationResult', {
        method: 'POST',
        headers: this.buildHeaders(true),
        body: JSON.stringify({ checkpointId, result }),
      });
    } catch {
      /* 回传失败由后端超时处理 */
    }
  }
}
