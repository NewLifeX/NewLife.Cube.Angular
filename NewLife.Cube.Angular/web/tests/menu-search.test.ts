/**
 * 菜单搜索参与规则：仅显式 searchable=false 排除，未标记/隐藏菜单沿用原行为。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  flattenMenus,
  isSearchableMenu,
  searchMenus,
  type MenuTreeItem,
} from '../src/app/utils/menu-search.ts';

function item(
  id: number,
  displayName: string,
  url: string,
  options: Partial<MenuTreeItem> = {},
): MenuTreeItem {
  return {
    id,
    name: displayName || `menu${id}`,
    displayName,
    parentId: 0,
    url,
    visible: true,
    children: [],
    ...options,
  };
}

describe('菜单搜索 searchable 规则', () => {
  it('扁平化保留显式 searchable=false，未标记默认参与', () => {
    const flat = flattenMenus([
      item(1, '显式排除', '/Admin/Disabled', { searchable: false }),
      item(2, '未标记', '/Admin/Legacy'),
      item(3, '显式参与', '/Admin/Enabled', { searchable: true }),
    ]);

    assert.equal(flat[0].searchable, false);
    assert.equal(flat[1].searchable, true);
    assert.equal(flat[2].searchable, true);
  });

  it('只排除显式 searchable=false，隐藏但未标记的菜单仍可搜索', () => {
    const menus = [
      item(1, '租户成员', '/Admin/TenantUser', { visible: false, searchable: false }),
      item(2, '隐藏可搜', '/Admin/HiddenSearchable', { visible: false, searchable: true }),
      item(3, '未标记隐藏', '/Admin/LegacyHidden', { visible: false }),
      item(4, '显式禁搜', '/Admin/VisibleDisabled', { searchable: false }),
      item(5, '用户管理', '/Admin/User', { searchable: true }),
    ];

    const ids = searchMenus(menus, '/Admin').map((row) => row.menu.id).sort((a, b) => a - b);
    assert.deepEqual(ids, [2, 3, 5]);
  });

  it('父节点显式禁搜不株连未标记的子菜单', () => {
    const menus = [
      item(1, '分组', '/Admin/Group', {
        searchable: false,
        children: [item(2, '可搜子页', '/Admin/Group/Child', { parentId: 1 })],
      }),
    ];

    const ids = searchMenus(menus, '分组').map((row) => row.menu.id);
    assert.equal(ids.includes(1), false);
    assert.equal(ids.includes(2), true);
  });

  it('isSearchableMenu 以显式 false 为准，无地址节点不参与', () => {
    assert.equal(isSearchableMenu({ url: '/Admin/User' }), true);
    assert.equal(isSearchableMenu({ url: '/Admin/User', searchable: false }), false);
    assert.equal(isSearchableMenu({ url: '/Admin/User', searchable: true }), true);
    assert.equal(isSearchableMenu({ url: '' }), false);
  });
});
