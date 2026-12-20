/**
 * 分页参数：页码 1-based，默认值不写 URL。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizePageIndex, withPagination } from '../src/app/utils/pagination.ts';

describe('分页参数', () => {
  it('页码归一化将 0、负数和非数字视为第一页', () => {
    assert.equal(normalizePageIndex(0), 1);
    assert.equal(normalizePageIndex(-3), 1);
    assert.equal(normalizePageIndex(Number.NaN), 1);
    assert.equal(normalizePageIndex(2.9), 2);
  });

  it('第一页与每页 20 条不写入查询串', () => {
    assert.deepEqual(withPagination({ RoleId: 1 }, 1, 20), { RoleId: 1 });
    assert.deepEqual(withPagination({ pageIndex: 2, pageSize: 50 }, 1, 20), {});
  });

  it('非默认页码或每页条数只带发生变化的项', () => {
    assert.deepEqual(withPagination({ RoleId: 1 }, 2, 20), { RoleId: 1, pageIndex: 2 });
    assert.deepEqual(withPagination({ RoleId: 1 }, 1, 50), { RoleId: 1, pageSize: 50 });
    assert.deepEqual(withPagination({}, 3, 100), { pageIndex: 3, pageSize: 100 });
  });
});
