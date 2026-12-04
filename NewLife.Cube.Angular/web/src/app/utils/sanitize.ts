/**
 * HTML / Markdown 内容清理与上传限制。
 *
 * 后端字段（HTML/Markdown）、AI 回复、站点版权都可能包含用户内容。皮肤在注入
 * 前统一走本模块：移除脚本类标签、事件属性与危险协议，保留安全的结构标签。
 * 上传校验同时限制扩展名与大小，防止把可执行文件当图片上传。
 */

/** 直接丢弃的标签（含内容） */
const BLOCK_TAGS = ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'select', 'option'];

/** 允许保留的标签 */
const ALLOWED_TAGS = new Set([
  'a', 'abbr', 'b', 'blockquote', 'br', 'caption', 'code', 'col', 'colgroup', 'dd', 'del', 'div', 'dl', 'dt',
  'em', 'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'ins', 'kbd', 'li',
  'mark', 'ol', 'p', 'pre', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td',
  'tfoot', 'th', 'thead', 'tr', 'u', 'ul', 'br',
]);

/** 允许的 class 前缀（Markdown 渲染器产出的语义类名） */
function safeClass(value: string): string {
  return value
    .split(/\s+/)
    .filter((name) => /^(ai-|lang-|language-|md-|hljs)/.test(name))
    .join(' ');
}

/** 清理单个属性；返回空串表示丢弃 */
function sanitizeAttribute(tag: string, name: string, value: string): string {
  const lower = name.toLowerCase();
  if (lower.startsWith('on')) return '';
  if (lower === 'style') return '';
  if (lower === 'srcdoc' || lower === 'formaction' || lower === 'xlink:href') return '';
  if (lower === 'class') {
    const safe = safeClass(value);
    return safe ? `class="${safe}"` : '';
  }
  if (lower === 'href' || lower === 'src') {
    const url = value.trim();
    if (!isSafeUrl(url)) return '';
    return `${lower}="${escapeAttribute(url)}"`;
  }
  if (lower === 'target') return value === '_blank' ? 'target="_blank" rel="noopener noreferrer"' : '';
  if (['alt', 'title', 'width', 'height', 'colspan', 'rowspan', 'align', 'start', 'type'].includes(lower)) {
    return `${lower}="${escapeAttribute(value)}"`;
  }
  // 其它 data-* 一律丢弃（避免携带行为）
  return '';
}

/** 转义属性值中的双引号与尖括号 */
function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * URL 是否安全：仅允许 http(s)、mailto、tel、站内相对路径与 data:image。
 * 拒绝 javascript:、vbscript:、file: 与 data:text/html。
 */
export function isSafeUrl(url: string): boolean {
  const text = (url ?? '').trim();
  if (!text) return false;
  if (/^(https?:|mailto:|tel:|\/|\.{1,2}\/|#)/i.test(text)) return true;
  return /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(text);
}

/**
 * 清理 HTML 片段。按标签白名单重建，属性白名单保留，脚本类标签连同内容删除。
 * @param html 原始 HTML
 */
export function sanitizeHtml(html: string | null | undefined): string {
  let text = String(html ?? '');
  if (!text) return '';

  // 注释与脚本类标签整体移除（含内容）
  text = text.replace(/<!--[\s\S]*?-->/g, '');
  for (const tag of BLOCK_TAGS) {
    const paired = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    text = text.replace(paired, '');
    const selfClosing = new RegExp(`<\\/?${tag}\\b[^>]*\\/?>`, 'gi');
    text = text.replace(selfClosing, '');
  }

  return text.replace(/<\/?([a-zA-Z][\w-]*)((?:\s+[^>]*?)?)\/?>/g, (match, rawName: string, rawAttrs: string) => {
    const name = rawName.toLowerCase();
    if (!ALLOWED_TAGS.has(name)) return '';
    const closing = match.startsWith('</');
    if (closing) return `</${name}>`;

    const attrs: string[] = [];
    const attrPattern = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
    let hit: RegExpExecArray | null;
    while ((hit = attrPattern.exec(rawAttrs ?? ''))) {
      const attrName = hit[1];
      const attrValue = hit[2] ?? hit[3] ?? hit[4] ?? '';
      const safe = sanitizeAttribute(name, attrName, attrValue);
      if (safe) attrs.push(safe);
    }
    const attrText = attrs.length ? ' ' + attrs.join(' ') : '';
    const voidTag = ['br', 'hr', 'img'].includes(name);
    return voidTag ? `<${name}${attrText} />` : `<${name}${attrText}>`;
  });
}

/** 清理 Markdown 渲染后的 HTML（与 sanitizeHtml 同规则） */
export function sanitizeMarkdownHtml(html: string | null | undefined): string {
  return sanitizeHtml(html);
}

/** 上传校验选项 */
export interface UploadOptions {
  /** 允许的扩展名（含点，小写）；空表示不限制 */
  accept?: string[];
  /** 单文件大小上限（MB），默认 10 */
  maxSizeMB?: number;
}

/** 上传校验结果 */
export interface UploadCheck {
  ok: boolean;
  /** 失败原因键：type / size */
  reason?: 'type' | 'size';
  /** 实际大小（MB） */
  sizeMB: number;
  /** 扩展名 */
  ext: string;
}

/** 取文件扩展名（小写含点） */
export function fileExtension(name: string): string {
  const index = (name ?? '').lastIndexOf('.');
  return index >= 0 ? name.slice(index).toLowerCase() : '';
}

/**
 * 校验上传文件。
 * @param file 文件（File / 名称 + 大小对象）
 * @param options 限制
 */
export function validateUpload(
  file: { name?: string; size?: number; type?: string } | null | undefined,
  options: UploadOptions = {},
): UploadCheck {
  const name = file?.name ?? '';
  const size = Number(file?.size ?? 0);
  const sizeMB = Math.round((size / 1024 / 1024) * 100) / 100;
  const ext = fileExtension(name);
  const accept = (options.accept ?? []).map((item) => item.toLowerCase());
  if (accept.length && (!ext || !accept.includes(ext))) return { ok: false, reason: 'type', sizeMB, ext };
  const max = options.maxSizeMB ?? 10;
  if (size > max * 1024 * 1024) return { ok: false, reason: 'size', sizeMB, ext };
  return { ok: true, sizeMB, ext };
}

/** 图片扩展名 */
export const IMAGE_ACCEPT = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.ico'];

/** 附件扩展名（附件字段） */
export const FILE_ACCEPT = [
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.ico',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.csv',
  '.json', '.xml', '.zip', '.rar', '.7z', '.gz', '.tar', '.mp3', '.mp4', '.wav', '.webm',
];

/** 列表导入支持的扩展名（Zip 内自动识别） */
export const IMPORT_ACCEPT = ['.xlsx', '.xls', '.csv', '.json', '.xml', '.zip'];
