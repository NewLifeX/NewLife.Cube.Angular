/**
 * 关联字段远程模糊选择的纯逻辑（推荐指标 SPA-20r）。
 *
 * 大基数外键（用户、租户）后端不下发 `dataSource`，只给 `mapProvider`。这里负责：
 * - 按实体名推导检索接口（用户走 `/Cube/UserSearch?key=`，其它实体走 `/api/{entity}?q=`）；
 * - 把返回行归一为下拉选项，显示 `mapProvider.display`，提交关联键；
 * - 保留当前选中项，避免回显变成裸编号。
 */

import {
  MAP_SEARCH_LIMIT,
  buildMapSearchRequest,
  extractMapRows,
  isUserProvider as isUserProviderShared,
  toMapOption as toMapOptionShared,
} from '@newlifex/cube';
import type { MapProviderMeta } from './meta-extras.ts';

/** 下拉选项 */
export interface MapOption {
  value: number | string;
  label: string;
}

/**
 * 关联表是否是用户实体（走专用模糊检索接口）。
 *
 * 判定已上收到 `@newlifex/cube`。
 *
 * @param provider 关联表信息
 * @returns 用户实体返回 true
 */
export function isUserProvider(provider: MapProviderMeta | null | undefined): boolean {
  return isUserProviderShared(provider as { entity?: string } | null | undefined);
}

/**
 * 检索地址与参数。
 *
 * 关键字参数名与条数上限取共享包口径（统一 `key`）；接口地址按区域拼 `/api/{area}/{entity}`，
 * 用户实体走 `/Cube/UserSearch`。
 *
 * @param provider 关联表信息
 * @param keyword 关键字（可为空，表示取默认前若干条）
 * @returns 请求地址与查询参数
 */
export function mapSearchRequest(
  provider: MapProviderMeta,
  keyword: string,
): { url: string; params: Record<string, unknown> } {
  const shared = buildMapSearchRequest(provider as never, keyword);
  if (isUserProvider(provider)) return { url: shared.url, params: shared.params };

  // 共享包已按后端下发的 area 拼好 /api/{area}/{entity}，这里只处理历史形态：
  // 实体名本身带区域前缀（Admin/Tenant）时按原样使用
  const raw = (provider.entity ?? '').trim().replace(/^\/+/, '').replace(/^api\//i, '');
  const url = raw.includes('/') ? `/api/${raw}` : shared.url;
  return { url, params: shared.params };
}

/**
 * 行 → 下拉选项。
 *
 * 键与显示字段的归一走共享包；本皮肤额外认 `code` 作为显示字段的兜底。
 *
 * @param row 列表行
 * @param provider 关联表信息
 * @returns 下拉选项；无法构造时 null
 */
export function toMapOption(row: Record<string, unknown> | null | undefined, provider: MapProviderMeta): MapOption | null {
  if (!row || typeof row !== 'object') return null;
  const one = toMapOptionShared(provider as never, row);
  return one ? { value: one.value, label: one.label } : null;
}

/**
 * 统一响应信封：兼容 `{ data: [...] }`、`{ data: { data: [...] } }` 与直接数组。
 *
 * 实现已上收到 `@newlifex/cube`。
 *
 * @param body 接口响应体
 * @returns 行数组
 */
export function unwrapMapRows(body: unknown): Record<string, unknown>[] {
  return extractMapRows(body);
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
    .slice(0, MAP_SEARCH_LIMIT);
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
