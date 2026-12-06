/** JSON 文本工具。表单编辑、只读详情与列表摘要共用，非法文本原样保留 */

function toText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value);
  }
}

/** 解析 JSON 文本。空字符串视为合法 */
export function parseJsonText(value: unknown): { ok: true; value: unknown } | { ok: false; message: string } {
  const text = toText(value);
  if (!text.trim()) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) };
  }
}

/** 判断文本是否为合法 JSON */
export function isValidJsonText(value: unknown): boolean {
  return parseJsonText(value).ok;
}

/** 格式化 JSON（2 空格缩进）。非法文本原样返回 */
export function formatJsonText(value: unknown, indent = 2): string {
  const text = toText(value);
  if (!text.trim()) return '';
  const result = parseJsonText(text);
  if (!result.ok) return text;
  try {
    return JSON.stringify(result.value, null, Math.max(0, indent)) ?? text;
  } catch {
    return text;
  }
}

/** 压缩 JSON。非法文本原样返回 */
export function compactJsonText(value: unknown): string {
  const text = toText(value);
  if (!text.trim()) return '';
  const result = parseJsonText(text);
  if (!result.ok) return text;
  try {
    return JSON.stringify(result.value) ?? text;
  } catch {
    return text;
  }
}

/** 列表单行摘要 */
export function jsonPreview(value: unknown, maxLength = 120): string {
  if (maxLength <= 0) return '';
  const line = compactJsonText(value).replace(/[\r\n\t]+/g, ' ');
  return line.length > maxLength ? `${line.slice(0, maxLength)}…` : line;
}
