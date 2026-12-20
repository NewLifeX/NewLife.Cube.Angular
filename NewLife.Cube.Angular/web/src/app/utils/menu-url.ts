/**
 * 后端菜单/快捷入口地址归一。
 *
 * 历史菜单可能带 ASP.NET 应用根路径前缀 `~/` 或 `/~/`，Angular 路由
 * 不能直接匹配；只处理站内地址，外链原样保留。
 */

/**
 * 是否为不经过 Angular 路由的地址。
 *
 * @param url 原始地址
 * @returns 外链、协议地址或片段链接返回 true
 */
export function isExternalMenuUrl(url: string): boolean {
  const text = (url ?? '').trim();
  return /^(https?:)?\/\//i.test(text) || /^(mailto|tel):/i.test(text) || text.startsWith('#');
}

/**
 * 剥掉历史 `~/` / `/~/` 根路径前缀，保留查询串与片段。
 *
 * @param url 原始地址
 * @returns 归一后的地址
 */
export function normalizeLegacyMenuUrl(url: string): string {
  const text = (url ?? '').trim();
  if (!text || isExternalMenuUrl(text)) return text;
  if (text.startsWith('/~/')) return text.slice(2);
  if (text.startsWith('~/')) return `/${text.slice(2)}`;
  return text;
}
