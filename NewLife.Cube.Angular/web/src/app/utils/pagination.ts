/**
 * 列表分页参数口径。
 *
 * 共享层 `PageParams` 的页码从 1 开始、每页默认 20 条。默认值无需写入
 * 查询串，只发送发生变化的分页项，与最新 Vue 皮肤的列表请求保持一致。
 */

/** 默认页码（1-based） */
export const DEFAULT_PAGE_INDEX = 1;

/** 后端默认每页条数 */
export const DEFAULT_PAGE_SIZE = 20;

/**
 * 归一化页码：小于等于 1、非数字一律视为第一页。
 *
 * @param value 传入页码
 * @returns 合法页码
 */
export function normalizePageIndex(value: number): number {
  return Number.isFinite(value) && value > DEFAULT_PAGE_INDEX ? Math.trunc(value) : DEFAULT_PAGE_INDEX;
}

/**
 * 给查询参数补分页项；默认的页码 1 与每页 20 条不写入。
 *
 * @param params 查询条件
 * @param pageIndex 当前页码
 * @param pageSize 每页条数
 * @returns 补好分页的新对象
 */
export function withPagination(
  params: Record<string, unknown>,
  pageIndex: number,
  pageSize: number,
): Record<string, unknown> {
  const page = normalizePageIndex(pageIndex);
  const out: Record<string, unknown> = { ...params };
  if (page > DEFAULT_PAGE_INDEX) out['pageIndex'] = page;
  else delete out['pageIndex'];
  if (Number.isFinite(pageSize) && pageSize > 0 && Math.trunc(pageSize) !== DEFAULT_PAGE_SIZE) {
    out['pageSize'] = Math.trunc(pageSize);
  } else {
    delete out['pageSize'];
  }
  return out;
}
