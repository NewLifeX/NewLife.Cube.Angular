/**
 * 多选搜索：控件识别与数组→逗号串提交。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DataField } from '@newlifex/cube';
import {
  buildSearchParams,
  isMultiSearchField,
  resolveSearchControl,
} from '../src/app/utils/search.ts';

const field: DataField = {
  name: 'RoleIds',
  itemType: 'multipleSelect',
  multiple: true,
  dataSource: { '1': '管理员', '2': '普通用户' },
};

describe('多选搜索', () => {
  it('多选数据源字段仍走下拉并标记多选', () => {
    assert.equal(resolveSearchControl(field), 'select');
    assert.equal(isMultiSearchField(field), true);
    assert.equal(isMultiSearchField({ name: 'Name', multiple: true }), true);
    assert.equal(isMultiSearchField({ name: 'Name' }), false);
  });

  it('数组按后端约定拼成逗号串', () => {
    assert.deepEqual(buildSearchParams([field], { RoleIds: [1, 2] }), { RoleIds: '1,2' });
    assert.deepEqual(buildSearchParams([field], { RoleIds: ['a'] }), { RoleIds: 'a' });
  });

  it('空数组不提交参数，普通字段不受影响', () => {
    assert.deepEqual(buildSearchParams([field], { RoleIds: [] }), {});
    assert.deepEqual(
      buildSearchParams([{ name: 'Name' }, { name: 'Tag', multiple: true }], { Name: ' 用户 ', Tag: ['x', 'y'] }),
      { Name: '用户', Tag: 'x,y' },
    );
  });
});
