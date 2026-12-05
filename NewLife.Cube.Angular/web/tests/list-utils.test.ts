/**
 * 列表增强纯逻辑单元测试：列设置、树形、搜索、菜单搜索。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveWidget, type DataField, type MenuItem } from '@newlifex/cube';
import { applyColumnPrefs, buildColumnPrefs, defaultColumnPrefs } from '../src/app/utils/columns.ts';
import { buildTreeRows, detectTreeField } from '../src/app/utils/tree.ts';
import {
  buildSearchParams,
  conditionFieldsOf,
  findKeywordField,
  isKeywordField,
  isRangeField,
  isUserField,
  mapQueryParamsToSearchValues,
} from '../src/app/utils/search.ts';
import { findMenuChain, flattenMenus, searchMenus } from '../src/app/utils/menu-search.ts';

const fields: DataField[] = [
  { name: 'Id', displayName: '编号' },
  { name: 'Name', displayName: '名称' },
  { name: 'Secret', displayName: '密钥', visible: false },
];

describe('列设置', () => {
  it('默认隐藏元数据不可见字段', () => {
    const prefs = defaultColumnPrefs(fields);
    assert.deepEqual(prefs.hidden, ['Secret']);
    assert.deepEqual(prefs.order, ['Id', 'Name', 'Secret']);
    const result = applyColumnPrefs(fields, prefs);
    assert.deepEqual(result.map((f) => f.visible), [true, true, false]);
  });

  it('按 order 调整顺序并恢复隐藏列', () => {
    const prefs = { hidden: ['Name'], order: ['Name', 'Id', 'Secret'] };
    const result = applyColumnPrefs(fields, prefs);
    assert.deepEqual(result.map((f) => f.name), ['Name', 'Id', 'Secret']);
    // Secret 已在 order 中显式打开，Name 被隐藏
    assert.deepEqual(result.map((f) => f.visible), [false, true, true]);
  });

  it('隐藏集合优先于元数据默认可见', () => {
    const prefs = defaultColumnPrefs(fields);
    const result = applyColumnPrefs(fields, prefs);
    assert.equal(result.find((f) => f.name === 'Secret')?.visible, false);
  });

  it('build 生成大小写不敏感的隐藏集合', () => {
    const prefs = buildColumnPrefs(fields, ['secret']);
    assert.deepEqual(prefs.hidden, ['Secret']);
  });
});

describe('树形表格', () => {
  it('按父字段重建层级', () => {
    const rows = [
      { id: 1, parentId: 0, name: '根' },
      { id: 2, parentId: 1, name: '子' },
      { id: 3, parentId: 2, name: '孙' },
    ];
    const tree = buildTreeRows(rows, 'Id', 'ParentId');
    assert.equal(tree.length, 1);
    const children = tree[0]['children'] as Record<string, unknown>[];
    assert.equal(children.length, 1);
    assert.equal((children[0]['children'] as unknown[]).length, 1);
  });

  it('无根或成环时回退扁平数据', () => {
    const rows = [
      { id: 1, parentId: 2 },
      { id: 2, parentId: 1 },
    ];
    const tree = buildTreeRows(rows, 'Id', 'ParentId');
    assert.equal(tree.length, 2);
  });

  it('自动识别父字段', () => {
    assert.equal(detectTreeField(fields, 'Id'), undefined);
    assert.equal(detectTreeField([...fields, { name: 'ParentId', typeName: 'Int32' }], 'Id'), 'ParentId');
  });
});

describe('搜索参数', () => {
  it('剔除空值并处理区间字段', () => {
    const search = [
      { name: 'q', kind: 'keyword' } as DataField,
      { name: 'dtStart', kind: 'range', end: 'dtEnd' } as DataField,
      { name: 'Enable', typeName: 'Boolean' } as DataField,
    ];
    const params = buildSearchParams(search, { q: '  ', dtStart: '2026-01-01', dtEnd: '', Enable: false });
    assert.equal(params['q'], undefined);
    assert.equal(params['dtStart'], '2026-01-01');
    assert.equal(params['dtEnd'], undefined);
    assert.equal(params['Enable'], false);
  });

  it('识别关键字与区间字段', () => {
    assert.equal(isKeywordField({ name: 'Q' }), true);
    assert.equal(isRangeField({ name: 'a', kind: 'range' }), false);
    assert.equal(isRangeField({ name: 'a', kind: 'range', end: 'b' }), true);
  });

  it('关键字从普通条件中取出，仍按字段名提交', () => {
    const search = [
      { name: 'Category', typeName: 'String', dataSource: { A: 'A' } } as DataField,
      { name: 'q', kind: 'keyword', displayName: '关键字' } as DataField,
      { name: 'dtStart', kind: 'range', end: 'dtEnd' } as DataField,
    ];
    assert.equal(findKeywordField(search)?.name, 'q');
    assert.deepEqual(conditionFieldsOf(search).map((field) => field.name), ['Category', 'dtStart']);
    assert.deepEqual(buildSearchParams(search, { Category: 'A', q: ' abc ' }), { Category: 'A', q: 'abc' });
    // 只有关键字项时，条件列表为空但关键字仍能被识别（动作区照常渲染）
    assert.equal(conditionFieldsOf([{ name: 'q', kind: 'keyword' }]).length, 0);
  });

  it('识别 itemType=user 的大基数关联字段', () => {
    assert.equal(isUserField({ name: 'UserId', typeName: 'Int32', itemType: 'user' }), true);
    assert.equal(isUserField({ name: 'UserId', typeName: 'Int32', itemType: 'User' }), true);
    assert.equal(isUserField({ name: 'UserId', typeName: 'Int32' }), false);
    assert.deepEqual(buildSearchParams([{ name: 'UserId', typeName: 'Int32', itemType: 'user' }], { UserId: 3 }), {
      UserId: 3,
    });
  });

  it('字符串数据源字段渲染下拉而不是文本输入', () => {
    const category: DataField = { name: 'Category', typeName: 'String', dataSource: { A: '类别A' } };
    assert.equal(resolveWidget(category).widget, 'select');
  });

  it('URL 查询参数回填用户编号与区间，并保持字段名', () => {
    const search = [
      { name: 'q', kind: 'keyword' } as DataField,
      { name: 'UserId', typeName: 'Int32', itemType: 'user' } as DataField,
      { name: 'dtStart', typeName: 'DateTime', kind: 'range', end: 'dtEnd' } as DataField,
    ];
    const values = mapQueryParamsToSearchValues(search, {
      q: 'admin',
      userid: '3',
      DTSTART: '2026-01-01',
      dtEnd: '2026-01-31',
    });
    assert.deepEqual(values, {
      q: 'admin',
      UserId: 3,
      dtStart: '2026-01-01',
      dtEnd: '2026-01-31',
    });
    // 没有匹配的查询参数时返回空对象，不污染搜索表单
    assert.deepEqual(mapQueryParamsToSearchValues(search, { pageIndex: '1', sort: 'Id' }), {});
  });
});

describe('菜单搜索', () => {
  const menus: MenuItem[] = [
    {
      id: 1,
      name: 'School',
      displayName: '教务系统',
      parentId: 0,
      url: '/School',
      visible: true,
      children: [
        {
          id: 2,
          name: 'Student',
          displayName: '学生',
          parentId: 1,
          url: '/School/Student',
          visible: true,
          pinYin: 'XueSheng',
          initials: 'XS',
          children: [],
        },
      ],
    },
    {
      id: 3,
      name: 'Admin',
      displayName: '系统管理',
      parentId: 0,
      url: '/Admin',
      visible: true,
      children: [],
    },
  ];

  it('平坦化保留路径', () => {
    const flat = flattenMenus(menus);
    assert.equal(flat.length, 3);
    assert.equal(flat[1].path, '教务系统 › 学生');
  });

  it('按中文、拼音、首字母搜索', () => {
    assert.equal(searchMenus(menus, '学生')[0].menu.url, '/School/Student');
    assert.equal(searchMenus(menus, 'xuesheng')[0].menu.url, '/School/Student');
    assert.equal(searchMenus(menus, 'xs')[0].menu.url, '/School/Student');
    assert.equal(searchMenus(menus, '不存在的菜单').length, 0);
  });

  it('查找菜单链', () => {
    const chain = findMenuChain(menus, '/School/Student');
    assert.deepEqual(chain.map((item) => item.id), [1, 2]);
  });
});
