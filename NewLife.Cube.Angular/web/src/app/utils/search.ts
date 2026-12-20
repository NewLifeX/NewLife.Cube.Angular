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
import { columnWidthRangeOf, mapProviderOf, type MapProviderMeta } from './meta-extras.ts';

/** 是否关键字字段 */
export function isKeywordField(field: DataField): boolean {
  const name = (field.name ?? '').toLowerCase();
  return field.kind === 'keyword' || name === 'q' || name === 'keyword';
}

/** 搜索控件类型（皮肤职责：把抽象类型映射到具体控件） */
export type SearchControl =
  /** 不渲染该搜索项 */
  | 'hidden'
  /** 远程模糊选择关联键（大基数关联，如用户 / 租户） */
  | 'map'
  /** 区间输入起止 */
  | 'range'
  /** 大基数用户模糊选择（itemType=user） */
  | 'user'
  /** 布尔单选 */
  | 'boolean'
  /** 下拉（数据源 / 值集） */
  | 'select'
  /** 异步 LOV 值集（由 FieldInput 加载 /Cube/Lookup） */
  | 'lov'
  /** 省市区级联（由 FieldInput 按 areaLevel 渲染多个下拉） */
  | 'area'
  /** 默认文本 */
  | 'text';

/** 数值类型名（小写）：无数据源、无映射时不做区间查询 */
const NUMERIC_TYPE_NAMES = new Set([
  'int16', 'int32', 'int64', 'uint16', 'uint32', 'uint64', 'byte', 'sbyte', 'single', 'double', 'decimal',
]);

/** 是否数值类型 */
export function isNumericType(field: DataField): boolean {
  return NUMERIC_TYPE_NAMES.has((field.typeName ?? '').trim().toLowerCase());
}

/** 数据源是否有内容（后端可能给空对象） */
export function hasDataSource(field: DataField): boolean {
  const source = field.dataSource;
  return !!source && typeof source === 'object' && Object.keys(source).length > 0;
}

/** 关联表映射（外键）信息 */
export function mapProviderField(field: DataField): MapProviderMeta | undefined {
  return mapProviderOf(field as unknown as Record<string, unknown>);
}

/**
 * 是否映射字段（外键）。
 *
 * 后端新版本同时下发 `mapField` 与 `mapProvider`；旧版本可能只给 `mapField`
 * （有时配 `mapTypeName`）。任一存在都按关联处理，绝不退化成数字区间。
 *
 * @param field 搜索字段元数据
 * @returns 是否外键
 */
export function isMappedField(field: DataField): boolean {
  const source = field as unknown as Record<string, unknown>;
  if (mapProviderOf(source)) return true;
  const mapField = String(source['mapField'] ?? source['MapField'] ?? '').trim();
  return mapField !== '';
}

/**
 * 解析搜索控件。
 *
 * 外键搜索项不得退化成「最小值/最大值」数字区间：
 * 1. 有 dataSource（关联表不大）→ 下拉，提交关联键；
 * 2. 有 mapProvider 无 dataSource（大基数关联）→ 远程模糊搜索，提交关联键；
 * 3. 只有 mapField、没有 mapProvider（旧版后端）→ 同样按关联处理，绝不落到区间；
 * 4. 无数据源、无映射的纯数值列 → 不渲染该搜索项；
 * 5. 其余沿用原有类型（区间 / 用户 / 布尔 / 下拉 / 文本）。
 *
 * 映射判断必须排在任何区间/数值判断之前：真实 `/meta` 中映射字段的 `typeName` 就是
 * `Int32`，先判数值会把外键当成数字区间。
 *
 * @param field 搜索字段元数据
 * @returns 搜索控件类型
 */
export function resolveSearchControl(field: DataField): SearchControl {
  if (isKeywordField(field)) return 'text';

  // 外键映射优先于任何区间/数值判断，否则会先命中数字区间
  if (isMappedField(field)) return hasDataSource(field) ? 'select' : 'map';

  if (isUserField(field)) return 'user';
  if (isRangeField(field)) return 'range';

  const typeName = (field.typeName ?? '').trim().toLowerCase();
  if (typeName === 'boolean') return 'boolean';
  if (hasDataSource(field)) return 'select';
  if (field.lovCode) return 'lov';
  if ((field.itemType ?? '').trim().toLowerCase().startsWith('area')) return 'area';

  // 无数据源、无映射的数值列：区间查询对运维无意义，按约定不提供该搜索项
  if (isNumericType(field)) return 'hidden';

  return 'text';
}

/**
 * 搜索控件的提交值归一。
 *
 * 关联键按数字提交（整型外键），其余保持原值；空值由 buildSearchParams 统一剔除。
 *
 * @param field 搜索字段
 * @param value 控件回传值
 * @returns 提交值
 */
export function normalizeSearchValue(field: DataField, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return value;
  if (!mapProviderField(field)) return value;
  const number = Number(value);
  return Number.isFinite(number) && String(value).trim() !== '' ? number : value;
}

/** 列表列宽区间（像素）；未声明时 undefined，保持原有列宽 */
export function resolveColumnWidthRange(field: DataField): { min: number; max: number } | undefined {
  return columnWidthRangeOf(field as unknown as Record<string, unknown>);
}

/** 是否区间字段 */
export function isRangeField(field: DataField): field is DataField & { end: string } {
  return field.kind === 'range' && !!field.end;
}

/** 是否用户关联字段（大基数关联，走远程模糊选择并提交用户编号） */
export function isUserField(field: DataField): boolean {
  return (field.itemType ?? '').toLowerCase() === 'user';
}

/** 是否多选搜索项（显式 multiple 或后端多选 ItemType） */
export function isMultiSearchField(field: DataField): boolean {
  const itemType = (field.itemType ?? '').trim().toLowerCase();
  return (
    field.multiple === true ||
    itemType === 'multipleselect' ||
    itemType === 'lovtablemulti' ||
    itemType === 'checkbox' ||
    itemType === 'checkboxes'
  );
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
const NUMERIC_TYPE_NAMES_SET = NUMERIC_TYPE_NAMES;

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
  if (isUserField(field) || NUMERIC_TYPE_NAMES_SET.has((field.typeName ?? '').toLowerCase())) {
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
    if (isMultiSearchField(field) && Array.isArray(value)) {
      const joined = value.map((item) => String(item)).join(',');
      if (joined) params[field.name] = joined;
      continue;
    }
    params[field.name] = typeof value === 'string' ? value.trim() : value;
  }

  // 区间结束值可能未出现在字段列表中（防御性剔除残留空值）
  for (const key of rangeEnds) {
    if (isEmptySearchValue(params[key])) delete params[key];
  }
  return params;
}
