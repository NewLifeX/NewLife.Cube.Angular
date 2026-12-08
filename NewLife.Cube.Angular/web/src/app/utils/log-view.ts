/**
 * 日志列表的审计排版逻辑（推荐指标 SPA-66r）。
 *
 * 日志页不该像普通增删改查：结论（成功/失败）要一眼可见，异常与详细信息要有足够宽度。
 * 这里按字段语义给出「角色 → 展示方式」的映射，页面据此排版，不改动后端元数据。
 */

/** 日志列的展示角色 */
export type LogColumnRole =
  /** 结论列（成功/失败），醒目展示 */
  | 'conclusion'
  /** 摘要列（动作/类别），常规展示 */
  | 'summary'
  /** 详情列（异常/参数/内容），给足宽度 */
  | 'detail'
  /** 其余常规列 */
  | 'normal';

/** 字段名 → 角色（全部小写比较） */
const CONCLUSION_NAMES = new Set(['success', 'succeeded', 'result', 'conclusion', 'status', 'isok']);
const SUMMARY_NAMES = new Set(['action', 'category', 'kind', 'title', 'name', 'type']);
const DETAIL_NAMES = new Set(['detail', 'remark', 'message', 'content', 'traceid', 'exception', 'stack', 'params', 'exparams', 'data']);

/** 结论列候选字段：只看布尔/文本且名字有语义的列 */
export function logColumnRole(fieldName: string): LogColumnRole {
  const name = (fieldName ?? '').trim().toLowerCase();
  if (CONCLUSION_NAMES.has(name)) return 'conclusion';
  if (SUMMARY_NAMES.has(name)) return 'summary';
  if (DETAIL_NAMES.has(name)) return 'detail';
  return 'normal';
}

/**
 * 结论文本与语义。
 *
 * 兼容布尔、字符串 `true/false`、数字 1/0 与中文结果词。
 *
 * @param value 单元格原值
 * @returns 文本与是否成功；无法判定时 success 为 undefined
 */
export function logConclusion(value: unknown): { text: string; success?: boolean } {
  if (value === null || value === undefined || value === '') return { text: '', success: undefined };
  if (typeof value === 'boolean') return { text: value ? '✓' : '✗', success: value };

  const text = String(value).trim();
  const lower = text.toLowerCase();
  if (lower === 'true' || lower === '1') return { text: '✓', success: true };
  if (lower === 'false' || lower === '0') return { text: '✗', success: false };
  if (/成功|success/i.test(text)) return { text, success: true };
  if (/失败|fail|error/i.test(text)) return { text, success: false };
  return { text, success: undefined };
}

/**
 * 结论列的宽度：放得下「成功/失败」与图标，又不过分挤占详情列。
 *
 * @returns 像素宽度
 */
export function logConclusionWidth(): number {
  return 96;
}

/**
 * 详情列的宽度：异常堆栈需要足够宽度阅读。
 *
 * @returns 像素宽度
 */
export function logDetailWidth(): number {
  return 420;
}

/** 是否需要为详情列打开悬浮全文 */
export function logDetailEllipsis(): boolean {
  return true;
}
