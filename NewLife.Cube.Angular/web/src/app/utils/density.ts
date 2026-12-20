/**
 * 列表显示密度（与最新 Vue 皮肤的数据契约一致）。
 */

export type DisplayDensity = 'compact' | 'medium' | 'comfortable';

export const DENSITY_STORAGE_KEY = 'cube-display-density';

const LEVELS: DisplayDensity[] = ['compact', 'medium', 'comfortable'];

/**
 * 归一化显示密度，非法值回退 medium。
 *
 * @param value 存储或界面传入的值
 * @returns 合法显示密度
 */
export function parseDensity(value: unknown): DisplayDensity {
  return LEVELS.includes(value as DisplayDensity) ? (value as DisplayDensity) : 'medium';
}
