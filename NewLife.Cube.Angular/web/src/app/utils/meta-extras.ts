/**
 * 元数据扩展字段读取（推荐指标 SPA-20r / SPA-21s）。
 *
 * 共享包 `@newlifex/cube` 的 `DataField` 类型尚未收录本批新增字段，后端 `/meta` 又会按
 * 需要下发 PascalCase 或 camelCase，因此统一在这里做大小写不敏感读取，避免各处各写一套。
 */

/** 关联表信息（后端 `/meta` 的 `mapProvider`） */
export interface MapProviderMeta {
  /** 实体名，如 User / Tenant / Department */
  entity?: string;
  /** 关联键字段名 */
  key?: string;
  /** 关联表主显示字段名 */
  display?: string;
  /** 关联表名，用于兜底接口地址 */
  table?: string;
}

/** 列宽区间（像素）；区间相等即等价固定宽度 */
export interface ColumnWidthRange {
  min: number;
  max: number;
}

/** 兼容字段名大小写：先精确、再忽略大小写 */
function pickRaw(source: Record<string, unknown> | null | undefined, name: string): unknown {
  if (!source) return undefined;
  if (name in source) return source[name];
  const lower = name.toLowerCase();
  for (const key of Object.keys(source))
    if (key.toLowerCase() === lower) return source[key];
  return undefined;
}

/** 取正数；非法值返回 undefined */
function positive(value: unknown): number | undefined {
  if (value == null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
}

/**
 * 解析关联表信息。
 *
 * 真实 `/meta` 中 `mapProvider` 与 `mapField` 同级，值为 `{entity,key,display,table}`；
 * 兼容上游曾用过的 `provider` / `table` 别名写法。只要求实体名非空，其余字段缺失时
 * 由消费方按默认值兜底——宁可解析出一个「不完整映射」，也不能让外键退化成数字区间。
 *
 * @param field 字段元数据
 * @returns 归一后的映射信息；无映射时返回 undefined
 */
export function mapProviderOf(field: Record<string, unknown> | null | undefined): MapProviderMeta | undefined {
  const raw = pickRaw(field, 'mapProvider') ?? pickRaw(field, 'MapProvider') ?? pickRaw(field, 'provider');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return withMapFallback(field, undefined);

  const source = raw as Record<string, unknown>;
  const entity = String(pickRaw(source, 'entity') ?? '').trim();
  if (!entity) return withMapFallback(field, undefined);

  return {
    entity,
    key: String(pickRaw(source, 'key') ?? '').trim() || undefined,
    display: String(pickRaw(source, 'display') ?? '').trim() || undefined,
    table: String(pickRaw(source, 'table') ?? '').trim() || undefined,
  };
}

/**
 * 旧版后端只有 `mapField` 时的降级映射。
 *
 * 用关联键名推导实体（如 TenantId → Tenant），实体名优先取 `mapTypeName` 派生的
 * 名称，最后回退到表名；无法推导时返回一个仅含表名的空壳，由调用方决定是否渲染。
 *
 * @param field 字段元数据
 * @param provider 已解析的映射（为空时才降级）
 * @returns 映射信息或 undefined
 */
function withMapFallback(
  field: Record<string, unknown> | null | undefined,
  provider: MapProviderMeta | undefined,
): MapProviderMeta | undefined {
  if (provider) return provider;
  const mapField = String(pickRaw(field, 'mapField') ?? pickRaw(field, 'MapField') ?? '').trim();
  if (!mapField) return undefined;
  // 关联键 TenantId → Tenant；RoleId → Role。没有实体名时至少保留一个可用的映射壳
  const entity = mapField.replace(/Id$/i, '') || mapField;
  return { entity, key: 'Id' };
}

/**
 * 解析列宽区间。
 *
 * 只声明了最大值时以 1 为下限；只声明了最小值时视为固定宽度（区间相等即等价固定宽度，
 * 与清单「声明区间的列切到 auto 列宽」一致，未声明的列保持原宽度）。
 * 区间倒挂时交换两端，避免把非法配置传给表格。
 *
 * @param field 列表字段元数据
 * @returns 列宽区间；两值都未声明时返回 undefined
 */
export function columnWidthRangeOf(field: Record<string, unknown> | null | undefined): ColumnWidthRange | undefined {
  const min = positive(pickRaw(field, 'minWidth') ?? pickRaw(field, 'MinWidth'));
  const max = positive(pickRaw(field, 'columnMaxWidth') ?? pickRaw(field, 'ColumnMaxWidth'));
  if (min === undefined && max === undefined) return undefined;
  if (min === undefined) return { min: 1, max: max! };
  if (max === undefined) return { min, max: min };
  return min <= max ? { min, max } : { min: max, max: min };
}

/**
 * 映射字段的关联键类型是否为整数。
 *
 * 只信后端下发的 `mapTypeName`（如 RoleId → Int32）。缺失时不猜测：
 * 名称以 Id 结尾也可能是字符串外键（租户编码、应用编码），强转会悄悄丢精度。
 *
 * @param field 字段元数据
 * @returns 关联键是否按整数提交（无法确定时 false，按原值提交）
 */
export function isNumericMapKey(field: Record<string, unknown> | null | undefined): boolean {
  const typeName = String(pickRaw(field, 'mapTypeName') ?? '').trim().toLowerCase();
  return /^(int|long|short|byte|uint)/.test(typeName);
}
