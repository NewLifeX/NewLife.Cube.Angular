/**
 * 菜单模糊搜索纯逻辑。
 *
 * 后端菜单树是嵌套结构，搜索先扁平化并保留祖先路径，再按
 * 「完全匹配 → 前缀 → 拼音首字母 → 全拼 → 包含 → 地址」打分排序。
 */

import type { MenuItem } from '@newlifex/cube';
import { normalizeLegacyMenuUrl as normalizeLegacyUrl } from './menu-url.ts';

/** 菜单树节点：共享类型未声明 remark/searchable，/Cube/MenuTree 实际会下发 */
export type MenuTreeItem = Omit<MenuItem, 'children'> & {
  remark?: string;
  /** 后端 MenuAttribute.Searchable；缺省表示参与搜索 */
  searchable?: boolean;
  children?: MenuTreeItem[];
};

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
  remark: string;
  visible: boolean;
  /** 是否参与菜单搜索：仅显式 searchable=false 为 false，未标记沿用原行为 */
  searchable: boolean;
  /** 是否为含子菜单的分组节点（仅用于列表页头前缀兜底的排除） */
  hasChildren: boolean;
}

/** 搜索结果 */
export interface MenuSearchResult {
  menu: FlatMenuItem;
  score: number;
}

/** 扁平化菜单树，保留根到当前节点的标题路径 */
export function flattenMenus(menus: MenuTreeItem[] | null | undefined): FlatMenuItem[] {
  const result: FlatMenuItem[] = [];

  const walk = (items: MenuTreeItem[], parents: string[]) => {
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
        remark: item.remark ?? '',
        visible: item.visible !== false,
        searchable: item.searchable !== false,
        hasChildren: (item.children?.length ?? 0) > 0,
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
 * 是否参与菜单搜索。
 *
 * 只有显式 `searchable=false` 排除；隐藏菜单未标记时仍保持原行为（可搜可直达），
 * 无地址的分类节点不参与。
 */
export function isSearchableMenu(menu: { url?: string | null; searchable?: boolean }): boolean {
  return Boolean(menu.url) && menu.searchable !== false;
}

/**
 * 搜索可跳转菜单。
 *
 * 多关键字要求全部命中；结果按匹配优先级排序，同分按标题长度升序。
 * 显式 searchable=false 的菜单不进入结果，未标记菜单保持原行为。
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
    if (!isSearchableMenu(menu)) continue;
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

/** 列表页头信息 */
export interface PageMenuInfo {
  title: string;
  remark: string;
}

/** 归一化菜单/路由地址：去掉查询、片段和末尾斜杠，大小写不敏感 */
function normalizeMenuUrl(value: string | null | undefined): string {
  let text = normalizeLegacyUrl((value ?? '').trim());
  const hash = text.indexOf('#');
  if (hash >= 0) text = text.slice(0, hash);
  const query = text.indexOf('?');
  if (query >= 0) text = text.slice(0, query);
  return text.replace(/\/+$/, '').toLowerCase();
}

/**
 * 查找当前路由对应的菜单。
 *
 * 匹配优先级：精确 > 后缀/前缀，避免树中靠前的短路径（如 /User）抢占
 * /Admin/User 这类更具体的地址；后缀/前缀取更长的地址，
 * 相同地址则可见菜单优先、隐藏菜单兜底。
 *
 * 前缀兜底只匹配叶子/实际页面：`/Admin` 这类含子菜单的分组节点只允许精确命中，
 * 避免访问不存在的 `/Admin/Ghost` 时显示分组标题；后缀兜底仍保持原行为。
 */
export function findPageMenu(menus: MenuTreeItem[] | null | undefined, path: string): FlatMenuItem | undefined {
  const target = normalizeMenuUrl(path);
  if (!target) return undefined;

  const candidates: { menu: FlatMenuItem; kind: number; url: string; order: number }[] = [];
  flattenMenus(menus).forEach((menu, order) => {
    const url = normalizeMenuUrl(menu.url);
    if (!url) return;
    let kind = -1;
    if (url === target) kind = 0;
    else if (target.endsWith(url) || (!menu.hasChildren && target.startsWith(url + '/'))) kind = 1;
    if (kind >= 0) candidates.push({ menu, kind, url, order });
  });
  if (!candidates.length) return undefined;

  candidates.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind - b.kind;
    if (a.kind === 0) {
      if (a.menu.visible !== b.menu.visible) return a.menu.visible ? -1 : 1;
      return a.order - b.order;
    }
    if (a.url.length !== b.url.length) return b.url.length - a.url.length;
    if (a.menu.visible !== b.menu.visible) return a.menu.visible ? -1 : 1;
    return a.order - b.order;
  });
  return candidates[0].menu;
}

/**
 * 解析列表页头：左侧菜单名，右侧菜单描述（remark）。
 *
 * 菜单不存在或菜单名称为空/纯空白时返回 null；描述为空/纯空白时只显示菜单名。
 */
export function resolvePageMenu(menus: MenuTreeItem[] | null | undefined, path: string): PageMenuInfo | null {
  const menu = findPageMenu(menus, path);
  if (!menu) return null;
  const title = (menu.title || '').trim() || (menu.name || '').trim();
  if (!title) return null;
  return { title, remark: (menu.remark || '').trim() };
}
