/**
 * 列表页头菜单匹配：精确 > 后缀/前缀、可见优先、空白兜底。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  findMenuChain,
  findPageMenu,
  flattenMenus,
  resolvePageMenu,
  type MenuTreeItem,
} from '../src/app/utils/menu-search.ts';

function item(
  id: number,
  url: string,
  displayName: string,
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

describe('列表页头菜单匹配', () => {
  it('精确地址优先，短后缀菜单不能抢占；相同地址可见优先', () => {
    const menus = [
      item(1, '/User', '短路径', { visible: false }),
      item(2, '/Admin/User', '隐藏管理', { visible: false, remark: '隐藏备注' }),
      item(3, '/Admin/User', '用户管理', { remark: '系统用户与角色维护' }),
    ];

    const matched = findPageMenu(menus, '/ADMIN/USER/?page=1#top');
    assert.equal(matched?.id, 3);
    assert.deepEqual(resolvePageMenu(menus, '/Admin/User'), {
      title: '用户管理',
      remark: '系统用户与角色维护',
    });
  });

  it('只有隐藏菜单时仍兜底显示', () => {
    const menus = [item(1, '/Admin/User', '隐藏管理', { visible: false, remark: '隐藏备注' })];
    assert.equal(findPageMenu(menus, '/Admin/User')?.id, 1);
  });

  it('没有精确地址时后缀取更长（更具体）的菜单', () => {
    const menus = [item(1, '/User', '用户'), item(2, '/Admin/User', '用户管理')];
    assert.equal(findPageMenu(menus, '/tenant/Admin/User')?.id, 2);
  });

  it('前缀与后缀都命中时同样取更长地址，避免短路径抢占', () => {
    const menus = [
      item(1, '/Admin', '系统管理'),
      item(2, '/Admin/User', '用户管理'),
      item(3, '/User', '用户'),
    ];
    assert.equal(findPageMenu(menus, '/Admin/User/Index')?.id, 2);
    assert.equal(findPageMenu(menus, '/tenant/Admin/User')?.id, 2);
  });

  it('精确地址优先于前缀，路径更深时按前缀兜底', () => {
    const menus = [item(1, '/Admin/User', '用户管理'), item(2, '/Admin/User/Index', '用户列表')];
    assert.equal(findPageMenu(menus, '/Admin/User')?.id, 1);
    assert.equal(findPageMenu([menus[0]], '/Admin/User/Index')?.id, 1);
  });

  it('分组菜单不参与前缀兜底，精确匹配仍可用', () => {
    const menus = [
      item(1, '/Admin', '系统管理', {
        children: [item(2, '/Admin/User', '用户管理', { parentId: 1 })],
      }),
    ];
    assert.equal(findPageMenu(menus, '/Admin')?.id, 1);
    assert.equal(findPageMenu(menus, '/Admin/Ghost'), undefined);
    assert.equal(resolvePageMenu(menus, '/Admin/Ghost'), null);
  });

  it('叶子/实际页面的前缀兜底仍生效', () => {
    const leaf = item(1, '/Admin', '实际页面');
    assert.equal(findPageMenu([leaf], '/Admin/Ghost')?.id, 1);

    const grouped = [
      item(1, '/Group', '分组菜单', {
        children: [item(2, '/Group/Leaf', '分组内页', { parentId: 1 })],
      }),
    ];
    assert.equal(findPageMenu(grouped, '/Group/Leaf/Detail')?.id, 2);
    assert.equal(findPageMenu(grouped, '/Group/Ghost'), undefined);
  });

  it('菜单不存在或名称纯空白时返回 null', () => {
    assert.equal(resolvePageMenu([], '/Admin/User'), null);
    assert.equal(resolvePageMenu(null, '/Admin/User'), null);
    assert.equal(resolvePageMenu([item(1, '/Admin/User', '   ', { name: '   ' })], '/Admin/User'), null);
    assert.equal(resolvePageMenu([item(1, '/Other', '其他')], '/Admin/User'), null);
  });

  it('显示名为空白时回退到名称，描述空白时不输出', () => {
    const menus = [
      item(1, '/Admin/User', '   ', { name: 'User', remark: ' 部门 ' }),
      item(2, '/Admin/Role', '角色管理', { remark: '   ' }),
    ];
    assert.deepEqual(resolvePageMenu(menus, '/Admin/User'), { title: 'User', remark: '部门' });
    assert.deepEqual(resolvePageMenu(menus, '/Admin/Role'), { title: '角色管理', remark: '' });
  });

  it('嵌套子菜单同样参与匹配', () => {
    const menus = [
      item(1, '/Admin', '系统管理', {
        children: [item(2, '/Admin/User', '用户管理', { parentId: 1 })],
      }),
    ];
    assert.equal(findPageMenu(menus, '/Admin/User')?.id, 2);
  });

  it('其他菜单行为不变：扁平化标记分组，面包屑链仍按原规则', () => {
    const menus = [
      item(1, '/Admin', '系统管理', {
        children: [item(2, '/Admin/User', '用户管理', { parentId: 1 })],
      }),
    ];
    const flat = flattenMenus(menus);
    assert.equal(flat.find((row) => row.id === 1)?.hasChildren, true);
    assert.equal(flat.find((row) => row.id === 2)?.hasChildren, false);
    assert.deepEqual(findMenuChain(menus, '/Admin/User').map((row) => row.id), [1, 2]);
  });
});
