import { translate } from './i18n.ts';

/**
 * 导入结果归一与失败行导出（C-07 逐行明细）。
 *
 * 后端 `/import` 现在返回：
 * `{ code:0, message, data:{ total, success, invalid, failed, errors:[{ row, message, sheet }] } }`
 * 其中 `row` 从 1 开始（不含表头），`0` 表示批次保存失败。
 *
 * 同时兼容旧形态：`{ data:{ success, failed, errors:[...] } }`、`{ message }`、直接数字或字符串。
 */

/** 单行失败信息 */
export interface ImportRowError {
  /** 行号（1 开始；0 表示批次保存失败或未知） */
  line: number;
  /** 失败原因 */
  message: string;
  /** 来源（文件或数据集名称） */
  sheet?: string;
}

/** 导入结果 */
export interface ImportResult {
  success: number;
  failed: number;
  /** 无效行数（空行等被跳过的行） */
  invalid: number;
  total: number;
  errors: ImportRowError[];
  /** 后端原始提示 */
  message: string;
  /** 是否整体失败（code!=0） */
  failedAll: boolean;
}

/** 支持导入的扩展名文案 */
export const IMPORT_EXT_TEXT = 'xlsx / xls / csv / json / xml / zip';

/** 从任意响应中提取数字 */
function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** 从字符串解析「成功 X 行，失败 Y 行」 */
export function parseImportMessage(message: string): { success: number; failed: number } {
  const text = message ?? '';
  const success = /(?:成功|success(?:ed)?)\s*[:：]?\s*(\d+)/i.exec(text)?.[1];
  const failed = /(?:失败|failed?|errors?)\s*[:：]?\s*(\d+)/i.exec(text)?.[1];
  return { success: num(success), failed: num(failed) };
}

/** 提取失败行 */
function parseErrors(value: unknown): ImportRowError[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') {
          const line = /(?:第|line\s*)\s*(\d+)/i.exec(item)?.[1];
          return { line: num(line), message: item };
        }
        const row = item as { line?: unknown; row?: unknown; message?: unknown; error?: unknown; sheet?: unknown };
        return {
          line: num(row?.line ?? row?.row),
          message: String(row?.message ?? row?.error ?? ''),
          sheet: row?.sheet == null ? undefined : String(row.sheet),
        };
      })
      .filter((item) => !!item.message);
  }
  if (typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>).map(([line, message]) => ({
      line: num(line),
      message: String(message ?? ''),
    }));
  }
  return [{ line: 0, message: String(value) }];
}

/**
 * 归一化导入响应。
 * @param response 共享包 importFile 的返回值或异常响应
 */
export function normalizeImportResult(response: unknown): ImportResult {
  const res = (response ?? {}) as {
    code?: unknown;
    message?: unknown;
    data?: unknown;
  };
  const code = Number(res.code ?? 0);
  const message = String(res.message ?? '');
  const data = res.data;

  let success = 0;
  let failed = 0;
  let invalid = 0;
  let errors: ImportRowError[] = [];
  let total = 0;

  if (data && typeof data === 'object') {
    const body = data as {
      success?: unknown;
      successCount?: unknown;
      failed?: unknown;
      failedCount?: unknown;
      invalid?: unknown;
      total?: unknown;
      errors?: unknown;
      rows?: unknown;
      message?: unknown;
    };
    success = num(body.success ?? body.successCount);
    failed = num(body.failed ?? body.failedCount);
    invalid = num(body.invalid);
    total = num(body.total) || success + failed + invalid;
    errors = parseErrors(body.errors ?? body.rows);
    if (!errors.length && Array.isArray(body.rows)) errors = parseErrors(body.rows);
    if (!failed && errors.length) failed = errors.length;
  } else if (typeof data === 'number') {
    success = num(data);
  } else if (typeof data === 'string') {
    const parsed = parseImportMessage(data);
    success = parsed.success;
    failed = parsed.failed;
  }

  const parsedMessage = parseImportMessage(message);
  if (!success && parsedMessage.success) success = parsedMessage.success;
  if (!failed && parsedMessage.failed) failed = parsedMessage.failed;
  if (!total) total = success + failed + invalid;

  return {
    success,
    failed,
    invalid,
    total,
    errors,
    message,
    failedAll: code !== 0,
  };
}

/** 结果是否成功（整体未失败且无失败行） */
export function isImportSuccess(result: ImportResult): boolean {
  return !result.failedAll && result.failed === 0;
}

/** CSV 单元格转义 */
function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * 生成失败行 CSV（列：行号,来源,原因）
 *
 * @param errors 失败明细
 * @returns CSV 文本（不含 BOM，下载时由调用方补）
 */
export function toImportErrorCsv(errors: ImportRowError[], lang?: string | null): string {
  const rows = [
    [translate('import.line', lang), translate('import.source', lang), translate('import.reason', lang)],
    ...errors.map((item) => [item.line > 0 ? String(item.line) : '', item.sheet ?? '', item.message ?? ''])];
  return rows.map((cells) => cells.map(csvCell).join(',')).join('\r\n');
}
