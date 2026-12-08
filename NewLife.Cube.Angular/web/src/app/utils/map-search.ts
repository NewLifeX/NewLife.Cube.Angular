/**
 * 关联字段远程模糊选择的纯逻辑（推荐指标 SPA-20r）。
 *
 * 大基数外键（用户、租户）后端不下发 `dataSource`，只给 `mapProvider`。这里负责：
 * - 按实体名推导检索接口（用户走 `/Cube/UserSearch?key=`，其它实体走 `/api/{entity}?q=`）；
 * - 把返回行归一为下拉选项，显示 `mapProvider.display`，提交关联键；
 * - 保留当前选中项，避免回显变成裸编号。
 */

import type { MapProviderMeta } from './meta-extras.ts';

/** 下拉选项 */
export interface MapOption {
  value: number | string;
  label: string;
}

/** 关联表是否是用户实体（走专用模糊检索接口） */
export function isUserProvider(provider: MapProviderMeta | null | undefined): boolean {
  return (provider?.entity ?? '').trim().toLowerCase() === 'user';
}

/**
 * 检索地址与参数。
 *
 * 用户实体在 `/Cube/UserSearch`（Admin 区域，`key` 参数）；其它实体按共享层约定
 * 走标准列表接口 `/api/{entity}`，关键字参数 `q`，取前 20 条。
 *
 * @param provider 关联表信息
 * @param keyword 关键字（可为空，表示取默认前若干条）
 * @returns 请求地址与查询参数
 */
export function mapSearchRequest(
  provider: MapProviderMeta,
  keyword: string,
): { url: string; params: Record<string, unknown> } {
  const text = (keyword ?? '').trim();
  if (isUserProvider(provider)) {
    return { url: '/Cube/UserSearch', params: text ? { key: text } : {} };
  }
  const entity = (provider.entity ?? '').trim();
  return {
    url: `/api/${entity}`,
    params: text ? { q: text, pageSize: 20 } : { pageSize: 20 },
  };
}

/** 从行中按字段名取值（后端默认 PascalCase，兼容 camelCase） */
function read(row: Record<string, unknown>, name: string): unknown {  if (name in row) return row[name];
  const lower = name.toLowerCase();
  for (const key of Object.keys(row))
    if (key.toLowerCase() === lower) return row[key];
  return undefined;
}

/**
 * 行 → 下拉选项。
 *
 * 关联键缺失时返回 null；显示名按 `display` → `displayName` → `name` → 主键顺序回退。
 *
 * @param row 列表行
 * @param provider 关联表信息
 * @returns 下拉选项；无法构造时 null
 */
export function toMapOption(row: Record<string, unknown> | null | undefined, provider: MapProviderMeta): MapOption | null {
  if (!row || typeof row !== 'object') return null;

  const keyName = provider.key || 'Id';
  const raw = read(row, keyName) ?? read(row, 'id') ?? read(row, 'Id');
  if (raw === undefined || raw === null || raw === '') return null;

  const displayName = provider.display || '';
  const label =
    (displayName ? read(row, displayName) : undefined) ??
    read(row, 'displayName') ??
    read(row, 'name') ??
    read(row, 'code') ??
    raw;

  return { value: raw as number | string, label: String(label ?? raw) };
}

/** 统一响应信封：兼容 `{ data: [...] }` 与直接数组 */
export function unwrapMapRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) return body as Record<string, unknown>[];
  const data = (body as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}

/**
 * 把响应归一为选项列表（上限 20）。
 *
 * @param body 接口响应体
 * @param provider 关联表信息
 * @returns 下拉选项
 */
export function toMapOptions(body: unknown, provider: MapProviderMeta): MapOption[] {
  return unwrapMapRows(body)
    .map((row) => toMapOption(row, provider))
    .filter((item): item is MapOption => item != null)
    .slice(0, 20);
}

/**
 * 保留当前选中项。
 *
 * 搜索结果不含当前选中键时补回原选项；外部（如 URL 参数）预填且没有原选项时显示 `#编号`。
 *
 * @param options 新选项
 * @param selected 当前选中键
 * @param previous 之前的选项（用于取回原标签）
 * @returns 合并后的选项
 */
export function mergeSelectedMapOption(
  options: MapOption[],
  selected: number | string | null | undefined,
  previous?: MapOption[],
): MapOption[] {
  if (selected === null || selected === undefined || selected === '') return options;
  if (options.some((item) => String(item.value) === String(selected))) return options;
  const known = previous?.find((item) => String(item.value) === String(selected));
  return [known ?? { value: selected, label: `#${selected}` }, ...options];
}
