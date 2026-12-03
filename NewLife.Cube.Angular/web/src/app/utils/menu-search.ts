/**
 * 菜单模糊搜索纯逻辑。
 *
 * 后端菜单树是嵌套结构，搜索先扁平化并保留祖先路径，再按
 * 「完全匹配 → 前缀 → 拼音首字母 → 全拼 → 包含 → 地址」打分排序。
 */

import type { MenuItem } from '@newlifex/cube';

/** 扁平化后的菜单项 */
export interface FlatMenuItem {
  id: number;
  name: string;
  title: string;
  url: string;
  parentId: number;
  path: string;
  pinYin: string;
  initials: string;
  permissions: Record<string, string>;
}

/** 搜索结果 */
export interface MenuSearchResult {
  menu: FlatMenuItem;
  score: number;
}

/** 扁平化菜单树，保留根到当前节点的标题路径 */
export function flattenMenus(menus: MenuItem[] | null | undefined): FlatMenuItem[] {
  const result: FlatMenuItem[] = [];

  const walk = (items: MenuItem[], parents: string[]) => {
    for (const item of items ?? []) {
      const title = item.displayName || item.name || '';
      const pathParts = [...parents, title].filter(Boolean);
      result.push({
        id: item.id,
        name: item.name ?? '',
        title,
        url: item.url ?? '',
        parentId: item.parentId ?? 0,
        path: pathParts.join(' › '),
        pinYin: item.pinYin ?? '',
        initials: item.initials ?? '',
        permissions: item.permissions ?? {},
      });
      if (item.children?.length) walk(item.children, pathParts);
    }
  };

  walk(menus ?? [], []);
  return result;
}

/** 关键词切分：忽略大小写，空白分隔 */
export function getSearchTokens(keyword: string): string[] {
  return (keyword ?? '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

/** 菜单打分。未命中返回 9，命中越精确分值越小 */
export function scoreMenu(menu: FlatMenuItem, keyword: string): number {
  const key = (keyword ?? '').toLowerCase();
  const title = menu.title.toLowerCase();
  const name = menu.name.toLowerCase();
  const url = menu.url.toLowerCase();
  const pinyin = menu.pinYin.toLowerCase();
  const initials = menu.initials.toLowerCase();
  const path = menu.path.toLowerCase();

  if (title === key) return 0;
  if (title.startsWith(key)) return 1;
  if (initials.startsWith(key)) return 2;
  if (pinyin.startsWith(key)) return 3;
  if (name.startsWith(key)) return 4;
  if (title.includes(key)) return 5;
  if (name.includes(key)) return 6;
  if (path.includes(key)) return 7;
  if (url.includes(key)) return 8;
  return 9;
}

/** 单个关键词是否命中 */
function matches(menu: FlatMenuItem, token: string): boolean {
  return (
    menu.title.toLowerCase().includes(token) ||
    menu.name.toLowerCase().includes(token) ||
    menu.url.toLowerCase().includes(token) ||
    menu.pinYin.toLowerCase().includes(token) ||
    menu.initials.toLowerCase().includes(token) ||
    menu.path.toLowerCase().includes(token)
  );
}

/**
 * 搜索可跳转菜单。
 *
 * 多关键字要求全部命中；结果按匹配优先级排序，同分按标题长度升序。
 */
export function searchMenus(
  menus: MenuItem[] | null | undefined,
  keyword: string,
  limit = 20,
): MenuSearchResult[] {
  const tokens = getSearchTokens(keyword);
  if (!tokens.length) return [];

  const results: MenuSearchResult[] = [];
  for (const menu of flattenMenus(menus)) {
    if (!menu.url) continue;
    if (!tokens.every((token) => matches(menu, token))) continue;
    results.push({ menu, score: scoreMenu(menu, tokens[0]) });
  }

  results.sort((a, b) => a.score - b.score || a.menu.title.length - b.menu.title.length);
  return results.slice(0, limit);
}

/** 查找路径对应的菜单链（根 → 当前） */
export function findMenuChain(menus: MenuItem[] | null | undefined, path: string): FlatMenuItem[] {
  const target = (path ?? '').toLowerCase().replace(/\/+$/, '');
  if (!target) return [];
  const flat = flattenMenus(menus);
  const match = flat.find((item) => item.url && target.endsWith(item.url.toLowerCase().replace(/\/+$/, '')));
  if (!match) return [];

  const chain: FlatMenuItem[] = [];
  let current: FlatMenuItem | undefined = match;
  while (current) {
    chain.unshift(current);
    current = current.parentId ? flat.find((item) => item.id === current!.parentId) : undefined;
  }
  return chain;
}
