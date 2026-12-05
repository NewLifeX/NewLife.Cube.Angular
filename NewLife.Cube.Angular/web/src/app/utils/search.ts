/**
 * 搜索参数构建。
 *
 * 后端 /meta 下发的 search 字段约定：
 * - kind=keyword：统一关键字框（字段名通常是 q）
 * - kind=range：区间搜索，start 字段名即字段 name，end 为区间结束参数名
 * - 其它：普通条件（枚举 / 布尔 / 文本）
 *
 * 空值（null/undefined/空串/空数组）一律不提交，避免后端把空条件当过滤。
 */

import type { DataField } from '@newlifex/cube';

/** 是否关键字字段 */
export function isKeywordField(field: DataField): boolean {
  const name = (field.name ?? '').toLowerCase();
  return field.kind === 'keyword' || name === 'q' || name === 'keyword';
}

/** 是否区间字段 */
export function isRangeField(field: DataField): field is DataField & { end: string } {
  return field.kind === 'range' && !!field.end;
}

/** 是否用户关联字段（大基数关联，走远程模糊选择并提交用户编号） */
export function isUserField(field: DataField): boolean {
  return (field.itemType ?? '').toLowerCase() === 'user';
}

/** 取关键字查询项；关键字单独放在动作区，不参与普通条件折叠 */
export function findKeywordField(fields: DataField[]): DataField | undefined {
  return fields.find((field) => isKeywordField(field));
}

/** 普通条件字段：排除关键字查询项 */
export function conditionFieldsOf(fields: DataField[]): DataField[] {
  return fields.filter((field) => !isKeywordField(field));
}

/** 数值类型名（小写），URL 查询串回填时还原为数字 */
const NUMERIC_TYPE_NAMES = new Set([
  'int16', 'int32', 'int64', 'uint16', 'uint32', 'uint64', 'byte', 'sbyte', 'single', 'double', 'decimal',
]);

/**
 * URL 查询参数回填为搜索表单值。
 *
 * 关键字、用户编号、区间起止等参数名与字段名大小写不敏感匹配；
 * 用户字段与数值字段还原为数字，其余保持 URL 原始值。
 */
export function mapQueryParamsToSearchValues(
  fields: DataField[],
  query: Record<string, unknown>,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  const lower = new Map(Object.entries(query).map(([key, value]) => [key.toLowerCase(), value]));
  const pick = (name: string) => {
    const value = lower.get(name.toLowerCase());
    return Array.isArray(value) ? value[0] : value;
  };

  for (const field of fields) {
    if (isRangeField(field)) {
      const start = pick(field.name);
      if (!isEmptySearchValue(start)) values[field.name] = coerceQueryValue(field, start);
      const end = pick(field.end);
      if (!isEmptySearchValue(end)) values[field.end] = coerceQueryValue(field, end);
      continue;
    }
    const value = pick(field.name);
    if (!isEmptySearchValue(value)) values[field.name] = coerceQueryValue(field, value);
  }
  return values;
}

/** URL 查询值按字段类型还原：用户编号与数值字段转数字 */
export function coerceQueryValue(field: DataField, value: unknown): unknown {
  if (isUserField(field) || NUMERIC_TYPE_NAMES.has((field.typeName ?? '').toLowerCase())) {
    const number = Number(value);
    if (Number.isFinite(number)) return number;
  }
  return value;
}

/** 值是否为空 */
export function isEmptySearchValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** 从搜索表单构建请求参数 */
export function buildSearchParams(
  fields: DataField[],
  form: Record<string, unknown>,
): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  const rangeEnds = new Set<string>();

  for (const field of fields) {
    if (isRangeField(field)) {
      const start = form[field.name];
      const end = form[field.end];
      if (!isEmptySearchValue(start)) params[field.name] = start;
      if (!isEmptySearchValue(end)) params[field.end] = end;
      rangeEnds.add(field.end);
      continue;
    }
    const value = form[field.name];
    if (isEmptySearchValue(value)) continue;
    params[field.name] = typeof value === 'string' ? value.trim() : value;
  }

  // 区间结束值可能未出现在字段列表中（防御性剔除残留空值）
  for (const key of rangeEnds) {
    if (isEmptySearchValue(params[key])) delete params[key];
  }
  return params;
}
