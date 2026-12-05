/**
 * 用户远程模糊搜索纯逻辑单元测试：响应解包、选项映射、外部预填占位。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  mergeSelectedUserOption,
  normalizeUserId,
  toUserOption,
  unwrapUserSearchItems,
} from '../src/app/utils/user-search.ts';

describe('用户模糊搜索', () => {
  it('兼容 ApiResponse 信封与直接数组', () => {
    assert.deepEqual(unwrapUserSearchItems({ data: [{ id: 1 }] }), [{ id: 1 }]);
    assert.deepEqual(unwrapUserSearchItems([{ id: 2 }]), [{ id: 2 }]);
    assert.deepEqual(unwrapUserSearchItems({ code: 0, data: null }), []);
    assert.deepEqual(unwrapUserSearchItems(null), []);
  });

  it('选项显示 displayName/name/code，并提交数字编号', () => {
    assert.deepEqual(toUserOption({ id: 1, name: 'admin', code: 'admin', displayName: '管理员' }), {
      value: 1,
      label: '管理员（admin）',
    });
    assert.deepEqual(toUserOption({ Id: 2, Name: 'test' }), { value: 2, label: 'test' });
    assert.deepEqual(toUserOption({ id: 3, code: 'only-code' }), { value: 3, label: 'only-code' });
    assert.equal(toUserOption({ id: 0, name: 'invalid' }), null);
  });

  it('外部预填编号显示 #id 占位，已有选项时保留原标签', () => {
    assert.deepEqual(mergeSelectedUserOption([], 5), [{ value: 5, label: '#5' }]);
    const known = { value: 5, label: '管理员（admin）' };
    assert.deepEqual(mergeSelectedUserOption([{ value: 1, label: 'a' }], 5, [known]), [
      known,
      { value: 1, label: 'a' },
    ]);
    const options = [{ value: 1, label: 'a' }];
    assert.equal(mergeSelectedUserOption(options, 1), options);
  });

  it('编号归一仅接受正整数', () => {
    assert.equal(normalizeUserId('3'), 3);
    assert.equal(normalizeUserId(3), 3);
    assert.equal(normalizeUserId(0), undefined);
    assert.equal(normalizeUserId(-1), undefined);
    assert.equal(normalizeUserId('abc'), undefined);
    assert.equal(normalizeUserId(null), undefined);
  });
});
