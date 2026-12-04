/**
 * Mermaid 图表渲染（AI 回复）。
 *
 * 不打包 mermaid（约 2.6MB）：站点通过 `/Cube/GetAiConfig` 的 MermaidUrl 下发脚本地址，
 * 首次遇到 ```mermaid 代码块才按需加载；未配置时回退公共 CDN。
 * 初始化固定 `securityLevel: 'strict'`，脚本加载失败或语法错误时保留原始代码块。
 */

/** 站点未下发 MermaidUrl 时的公共 CDN 回退地址 */
export const DEFAULT_MERMAID_URL = 'https://registry.npmmirror.com/mermaid/11.12.3/files/dist/mermaid.min.js';

/** window.mermaid 的最小接口 */
export interface MermaidApi {
  initialize(options: Record<string, unknown>): void;
  render(id: string, code: string): Promise<{ svg?: string }>;
}

declare global {
  interface Window {
    mermaid?: MermaidApi;
  }
}

let loader: Promise<MermaidApi | null> | null = null;
let loaderUrl = '';
let initialized = false;
let seq = 0;

/** 首次初始化固定 strict 安全级别，重复调用直接复用 */
function initMermaid(api: MermaidApi): MermaidApi {
  if (!initialized) {
    api.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'strict' });
    initialized = true;
  }
  return api;
}

/**
 * 按需加载 Mermaid 脚本。
 * @param url 脚本地址；空值回退 {@link DEFAULT_MERMAID_URL}
 * @returns Mermaid API；加载失败返回 null（调用方保持代码块展示）
 */
export function loadMermaid(url?: string): Promise<MermaidApi | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(null);
  const existing = window.mermaid;
  if (existing) return Promise.resolve(initMermaid(existing));

  const src = (url ?? '').trim() || DEFAULT_MERMAID_URL;
  if (loader && loaderUrl === src) return loader;

  loaderUrl = src;
  loader = new Promise<MermaidApi | null>((resolve) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => {
      if (window.mermaid) {
        resolve(initMermaid(window.mermaid));
        return;
      }
      loader = null;
      loaderUrl = '';
      resolve(null);
    };
    script.onerror = () => {
      loader = null;
      loaderUrl = '';
      resolve(null);
    };
    document.head.appendChild(script);
  });
  return loader;
}

/**
 * 把容器内的 ```mermaid 代码块渲染为 SVG。
 *
 * 只处理 `pre > code.language-mermaid`；渲染成功后替换整个 `pre`，失败保留代码块。
 * @param container 已挂载的消息容器
 * @param url Mermaid 脚本地址
 */
export async function renderMermaidBlocks(container: HTMLElement | null | undefined, url?: string): Promise<void> {
  if (!container) return;
  const blocks = Array.from(container.querySelectorAll<HTMLElement>('pre > code')).filter((code) =>
    (code.getAttribute('class') ?? '').toLowerCase().split(/\s+/).includes('language-mermaid'),
  );
  if (!blocks.length) return;

  const mermaid = await loadMermaid(url);
  if (!mermaid) return;

  for (const block of blocks) {
    const code = (block.textContent ?? '').trim();
    if (!code) continue;
    const pre = block.closest('pre') ?? block;
    try {
      const { svg } = await mermaid.render(`ai-mermaid-${Date.now()}-${++seq}`, code);
      if (!svg) continue;
      const holder = document.createElement('div');
      holder.className = 'ai-mermaid';
      holder.style.margin = '8px 0';
      holder.style.overflowX = 'auto';
      holder.innerHTML = svg;
      const svgEl = holder.querySelector('svg');
      if (svgEl) {
        svgEl.style.maxWidth = '100%';
        svgEl.style.height = 'auto';
        svgEl.style.display = 'block';
      }
      pre.replaceWith(holder);
    } catch {
      // 语法错误或渲染失败：保留代码块原文
    }
  }
}
