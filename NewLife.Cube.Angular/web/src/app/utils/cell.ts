import { translate } from './i18n.ts';

/**
 * 列表单元格渲染规则。
 *
 * 共享包的 `resolveWidget` 负责 ItemType → 控件；列表侧还需要决定「显示成什么」：
 * 布尔符号、枚举标签、彩色文字、图片缩略图、附件链接、Markdown 折叠、数值千分位/GMK、
 * 时长、密码掩码、超链接目标与行底色。所有这些都收敛在这里，模板只按 kind 分支。
 */

import {
  getFieldValue,
  resolveWidget,
  timeSpanToSeconds,
  timeSpanUnitOfDescription,
  type DataField,
  type WidgetType,
} from '@newlifex/cube';

/** 空值判定 */
function isBlank(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

/** 日期文本（yyyy-MM-dd HH:mm:ss） */
function formatDateText(value: unknown, withTime = true): string {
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

/** 通用字段文本（布尔/日期/字典/数组/对象） */
function formatValueText(field: DataField | null | undefined, value: unknown, lang?: string | null): string {
  if (isBlank(value)) return '';
  if (Array.isArray(value)) return value.map((item) => formatValueText(field, item, lang)).join(', ');
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  const typeName = (field?.typeName ?? '').toLowerCase();
  if (typeName === 'boolean') return value === true || value === 'true' || value === 1 ? translate('common.yes', lang) : translate('common.no', lang);
  if (typeName === 'datetime') return formatDateText(value);
  if (typeName === 'date') return formatDateText(value, false);
  const source = field?.dataSource;
  if (source && typeof source === 'object') {
    const hit = source[String(value)];
    if (hit !== undefined && hit !== null) return String(hit);
  }
  return String(value);
}

/** 单元格显示类型 */
export type CellKind =
  | 'text'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'multi'
  | 'date'
  | 'datetime'
  | 'time'
  | 'timespan'
  | 'color'
  | 'icon'
  | 'image'
  | 'file'
  | 'link'
  | 'html'
  | 'markdown'
  | 'json'
  | 'password'
  | 'readonly';

/** 字段控件类型 */
export function widgetOf(field: DataField): WidgetType {
  return resolveWidget(field).widget;
}

/** 是否有数据源（字典或值集） */
export function hasDictionary(field: DataField): boolean {
  return !!field.dataSource && Object.keys(field.dataSource).length > 0 || !!field.lovCode;
}

/** 解析单元格显示类型 */
export function resolveCellKind(field: DataField): CellKind {
  if (field.url) return 'link';
  const widget = widgetOf(field);
  switch (widget) {
    case 'switch':
    case 'checkbox':
      return 'boolean';
    case 'select':
      return field.multiple ? 'multi' : 'enum';
    case 'lov':
      return 'enum';
    case 'lovMulti':
      return 'multi';
    case 'mapSelect':
      return 'enum';
    case 'date':
      return 'date';
    case 'datetime':
      return 'datetime';
    case 'time':
      return 'time';
    case 'timeSpan':
      return 'timespan';
    case 'number':
    case 'mapInput':
      return 'number';
    case 'color':
      return 'color';
    case 'icon':
      return 'icon';
    case 'image':
      return 'image';
    case 'file':
      return 'file';
    case 'html':
      return 'html';
    case 'markdown':
      return 'markdown';
    case 'json':
    case 'code':
      return 'json';
    case 'password':
      return 'password';
    case 'readonly':
      return 'readonly';
    default:
      break;
  }
  if (hasDictionary(field)) return field.multiple ? 'multi' : 'enum';
  const typeName = (field.typeName ?? '').toLowerCase();
  if (typeName === 'boolean') return 'boolean';
  if (typeName === 'datetime') return 'datetime';
  if (typeName === 'date') return 'date';
  return 'text';
}

/** 链接 URL 模板中的 {字段} 是否都有行值；没有占位符视为有效（空 TraceId 不生成星尘坏链接） */
export function linkTemplateHasValue(template: string | undefined, row: Record<string, unknown>): boolean {
  if (!template) return false;
  return Array.from(template.matchAll(/\{(\w+)\}/g), (match) => match[1]).every((key) => {
    const value = getFieldValue(row, key);
    return value !== undefined && value !== null && value !== '';
  });
}

/** 千分位 */
export function formatThousands(value: number, scale?: number): string {
  const digits = Number.isFinite(Number(scale)) ? Math.max(0, Math.min(6, Number(scale))) : undefined;
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits ?? 6,
  }).format(value);
}

/** GMK 容量格式 */
export function formatGmk(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(2)}G`;
  if (abs >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(2)}M`;
  if (abs >= 1024) return `${(value / 1024).toFixed(2)}K`;
  return formatThousands(value);
}

/** 百分比 */
export function formatPercent(value: number, scale?: number): string {
  const digits = Number.isFinite(Number(scale)) ? Math.max(0, Math.min(4, Number(scale))) : 2;
  return `${value.toFixed(digits)}%`;
}

/** 时长文本（hh:mm:ss） */
export function formatTimeSpan(value: unknown, field: DataField): string {
  if (value === null || value === undefined || value === '') return '';
  const unit = timeSpanUnitOfDescription(field.description);
  const seconds = timeSpanToSeconds(value, unit);
  const abs = Math.abs(seconds);
  const hours = Math.floor(abs / 3600);
  const minutes = Math.floor((abs % 3600) / 60);
  const secs = Math.round(abs % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  const text = hours > 0 ? `${hours}:${pad(minutes)}:${pad(secs)}` : `${minutes}:${pad(secs)}`;
  return seconds < 0 ? `-${text}` : text;
}

/** 数值文本 */
export function formatNumberCell(field: DataField, value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value ?? '');
  const itemType = (field.itemType ?? '').toLowerCase();
  const typeName = (field.typeName ?? '').toLowerCase();
  if (itemType.includes('gmk') || /capacity|size/.test((field.name ?? '').toLowerCase())) return formatGmk(n);
  if (itemType.includes('percent') || itemType.includes('rate') || typeName === 'double' && /rate|percent/i.test(field.name ?? '')) {
    return formatPercent(n, field.scale);
  }
  if (itemType.includes('money') || itemType.includes('currency') || /amount|money|price|cost|fee/i.test(field.name ?? '')) {
    return `¥${formatThousands(n, field.scale ?? 2)}`;
  }
  return formatThousands(n, field.scale);
}

/** 枚举文本 */
export function dictionaryText(field: DataField, value: unknown): string {
  const key = String(value ?? '');
  const source = field.dataSource;
  if (source && source[key] !== undefined) return String(source[key]);
  return key;
}

/** 多选文本（逗号串 / 数组 / JSON 数组） */
export function multiText(field: DataField, value: unknown): string {
  if (Array.isArray(value)) return value.map((item) => dictionaryText(field, item)).join(', ');
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (Array.isArray(parsed)) return parsed.map((item) => dictionaryText(field, item)).join(', ');
    } catch {
      /* 普通文本 */
    }
  }
  return text.split(',').filter(Boolean).map((item) => dictionaryText(field, item.trim())).join(', ');
}

/** 布尔归一 */
export function boolOf(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'True' || value === 'yes';
}

/** 附件地址：支持附件编号与相对路径 */
export function attachmentUrl(value: unknown, kind: 'image' | 'file'): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (/^(https?:)?\/\//i.test(text) || text.startsWith('/') || text.startsWith('data:')) return text;
  if (/^\d+$/.test(text)) return kind === 'image' ? `/Cube/Image?id=${text}` : `/Cube/File?id=${text}`;
  return `/Cube/File?id=${encodeURIComponent(text)}`;
}

/** 单元格文本 */
export function cellText(field: DataField, value: unknown, lang?: string | null): string {
  const kind = resolveCellKind(field);
  if (value === null || value === undefined || value === '') return '';
  switch (kind) {
    case 'boolean':
      return boolOf(value) ? translate('common.yes', lang) : translate('common.no', lang);
    case 'enum':
      return dictionaryText(field, value);
    case 'multi':
      return multiText(field, value);
    case 'number':
      return formatNumberCell(field, value);
    case 'datetime':
      return formatDateText(value);
    case 'date':
      return formatDateText(value, false);
    case 'time':
      return String(value);
    case 'timespan':
      return formatTimeSpan(value, field);
    case 'password':
      return '••••••';
    case 'markdown':
    case 'html':
      return String(value).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    case 'json':
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
    default:
      return formatValueText(field, value);
  }
}

/** 行内启停开关的字段名：仅 `Enable` 一列可交互切换 */
export const ENABLE_FIELD_NAME = 'Enable';

/** 是否为实体 `Enable` 布尔字段（行内开关 / 批量启停的判定依据） */
export function isEnableField(field: DataField | null | undefined): boolean {
  if (!field) return false;
  return (field.name ?? '').toLowerCase() === ENABLE_FIELD_NAME.toLowerCase() && (field.typeName ?? '').toLowerCase() === 'boolean';
}

/** 行内开关是否可编辑：只认 `Enable` 布尔字段，且页面不是只读、字段本身未标记只读 */
export function canToggleEnableField(field: DataField | null | undefined, editable: boolean): boolean {
  return editable && isEnableField(field) && field?.readOnly !== true;
}

/** 行内开关提交体：只带主键与 Enable，禁止整行回写 */
export function buildEnableBody(pkName: string, pkValue: unknown, enable: boolean): Record<string, unknown> {
  return { [pkName]: pkValue, [ENABLE_FIELD_NAME]: enable };
}

/** 是否为长文本列（需要省略 + 悬浮） */
export function isLongTextCell(field: DataField): boolean {
  const kind = resolveCellKind(field);
  if (['html', 'markdown', 'json', 'text'].includes(kind)) {
    return (field.length ?? 0) > 120 || (field.length ?? 0) < 0 || ['html', 'markdown', 'json'].includes(kind);
  }
  return false;
}

/** 单元格 CSS 类 */
export function cellClass(field: DataField, row?: Record<string, unknown> | null): string {
  const classes: string[] = [];
  const staticClass = (field as { class?: string }).class;
  if (staticClass) classes.push(staticClass);
  const kind = resolveCellKind(field);
  classes.push(`cell-${kind}`);
  // 彩色文字：字段带 colorField，值为语义色名时映射到预置类
  const colorField = (field as { colorField?: string }).colorField;
  if (colorField && row) {
    const color = getFieldValue(row, colorField);
    if (typeof color === 'string' && /^(red|green|blue|orange|gold|gray|grey)$/i.test(color)) {
      classes.push(`column-color-${color.toLowerCase()}`);
    }
  }
  return classes.join(' ');
}

/** 行底色：rowClass / __class / meta.ui.rowClassField */
export function rowClassOf(
  row: Record<string, unknown> | null | undefined,
  rowClassField?: string | null,
): string {
  if (!row) return '';
  const direct = row['rowClass'] ?? row['__class'] ?? row['_rowClass'];
  if (typeof direct === 'string' && direct) return direct;
  if (rowClassField) {
    const value = getFieldValue(row, rowClassField);
    if (typeof value === 'string' && value) return value.startsWith('row-') ? value : `row-${value}`;
  }
  return '';
}
