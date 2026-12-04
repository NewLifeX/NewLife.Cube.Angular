/**
 * 列表/详情单元格格式化。
 *
 * 后端返回原始值（ISO 日期、布尔、字典值），统一在这里转成可读文本，
 * 避免各页面各自判断类型。
 */

import type { DataField } from '@newlifex/cube';
import { translate } from './i18n.ts';

/** 空值判定 */
function isBlank(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

/** 日期格式化（yyyy-MM-dd HH:mm:ss；无效日期返回空串） */
export function formatDateTime(value: unknown, withTime = true): string {
  if (isBlank(value)) return '';
  const text = String(value).trim();
  if (text.startsWith('0001-01-01')) return '';
  const date = value instanceof Date ? value : new Date(text.replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return text;
  const pad = (num: number) => String(num).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  if (!withTime) return day;
  return `${day} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** 单元格文本 */
export function formatFieldValue(field: DataField | null | undefined, value: unknown, lang?: string | null): string {
  if (isBlank(value)) return '';
  if (Array.isArray(value)) return value.map((item) => formatFieldValue(field, item, lang)).join(', ');
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  const typeName = (field?.typeName ?? '').toLowerCase();
  if (typeName === 'boolean') return value === true || value === 'true' || value === 1 ? translate('common.yes', lang) : translate('common.no', lang);
  if (typeName === 'datetime') return formatDateTime(value);
  if (typeName === 'date') return formatDateTime(value, false);

  const source = field?.dataSource;
  if (source && typeof source === 'object') {
    const hit = source[String(value)];
    if (hit !== undefined && hit !== null) return String(hit);
  }

  return String(value);
}

/** 行主键 */
export function rowKeyOf(row: Record<string, unknown> | null | undefined, primaryKey = 'Id'): unknown {
  if (!row) return undefined;
  const lower = primaryKey.toLowerCase();
  for (const key of Object.keys(row)) {
    if (key.toLowerCase() === lower) return row[key];
  }
  for (const key of Object.keys(row)) {
    if (key.toLowerCase() === 'id') return row[key];
  }
  return undefined;
}
