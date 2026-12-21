/**
 * Angular 皮肤明暗主题工具。
 *
 * 用户的主动选择保存在 localStorage；站点下发的默认主题只对没有本地选择的用户生效，
 * 且不写回本地存储。system 使用 prefers-color-scheme 解析为当前是否为深色。
 */

/** 用户主题偏好存储键，仅保存手动选择的 light / dark */
export const THEME_KEY = 'cube.angular.theme';

/** 后端 DefaultTheme 允许值 */
export type DefaultTheme = 'system' | 'light' | 'dark';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 浏览器是否使用深色系统主题；无法判断时按浅色处理 */
export function systemPrefersDark(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

/** 读取主题偏好；缺省跟随系统 */
export function loadDarkMode(): boolean {
  try {
    const saved = storage()?.getItem(THEME_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    /* 隐私模式 */
  }
  return systemPrefersDark();
}

/** 用户是否已主动保存过明暗主题偏好 */
export function hasThemePreference(): boolean {
  try {
    const saved = storage()?.getItem(THEME_KEY);
    return saved === 'dark' || saved === 'light';
  } catch {
    return false;
  }
}

/** 归一后端 DefaultTheme 值；非法值忽略 */
export function normalizeDefaultTheme(value: unknown): DefaultTheme | null {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return text === 'system' || text === 'light' || text === 'dark' ? text : null;
}

/** 从 GET /api/Admin/Angular 响应提取 DefaultTheme，兼容 ApiResponse 信封、直接对象与 PascalCase */
export function pickDefaultTheme(body: unknown): unknown {
  if (!body || typeof body !== 'object') return undefined;
  let payload = body as Record<string, unknown>;
  const inner = payload.data;
  if (inner && typeof inner === 'object' && !Array.isArray(inner)) payload = inner as Record<string, unknown>;
  return payload.defaultTheme ?? payload.DefaultTheme;
}

/** 将站点 DefaultTheme 解析为是否深色；system 按系统偏好解析，非法值返回 null */
export function resolveDefaultTheme(value: unknown, prefersDark = systemPrefersDark()): boolean | null {
  const theme = normalizeDefaultTheme(value);
  if (!theme) return null;
  return theme === 'dark' || (theme === 'system' && prefersDark);
}

/**
 * 仅在用户没有本地主题偏好时应用站点默认主题。
 *
 * @param value 后端 DefaultTheme
 * @param apply 应用明暗结果的回调（调用方负责不持久化）
 * @param prefersDark 系统是否深色
 * @returns 是否实际应用
 */
export function applySiteDefaultTheme(
  value: unknown,
  apply: (dark: boolean) => void,
  prefersDark = systemPrefersDark(),
): boolean {
  if (hasThemePreference()) return false;
  const dark = resolveDefaultTheme(value, prefersDark);
  if (dark === null) return false;
  apply(dark);
  return true;
}

/**
 * 读取皮肤默认主题并应用；请求失败静默忽略，保留当前主题。
 *
 * @param load 发送 GET /api/Admin/Angular 并返回 Axios 风格响应
 * @param apply 应用明暗结果的回调（调用方负责不持久化）
 */
export async function fetchSiteDefaultTheme(
  load: () => Promise<{ data?: unknown } | null | undefined>,
  apply: (dark: boolean) => void,
): Promise<void> {
  try {
    const res = await load();
    applySiteDefaultTheme(pickDefaultTheme(res?.data), apply);
  } catch {
    /* 皮肤设置读取失败沿用浏览器主题偏好，不阻塞页面 */
  }
}
