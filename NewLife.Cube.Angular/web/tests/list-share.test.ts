/**
 * 列表分享：查询条件过滤、链接解析与凭据提取。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  readSharePayload,
  readShareQuery,
  readShareToken,
  toAbsoluteShareUrl,
} from '../src/app/utils/list-share.ts';

describe('列表分享', () => {
  it('只保留锁定查询条件，剔除凭据/分页/空值', () => {
    assert.deepEqual(
      readShareQuery({
        token: 'secret',
        q: '张三',
        RoleId: '1',
        pageIndex: '2',
        pageSize: '50',
        _x: '内部',
        empty: '',
        multi: ['a', 'b'],
      }),
      { q: '张三', RoleId: '1', multi: 'a' },
    );
  });

  it('读取 token 支持字符串与数组首项', () => {
    assert.equal(readShareToken('t1'), 't1');
    assert.equal(readShareToken(['t2', 'ignored']), 't2');
    assert.equal(readShareToken(12), '');
  });

  it('相对路径补全为绝对地址，绝对地址保持原样', () => {
    assert.equal(toAbsoluteShareUrl('/Admin/User?q=a&token=t', 'http://localhost:7126'), 'http://localhost:7126/Admin/User?q=a&token=t');
    assert.equal(toAbsoluteShareUrl('Admin/User', 'http://localhost:7126/'), 'http://localhost:7126/Admin/User');
    assert.equal(toAbsoluteShareUrl('https://example.test/a', 'http://localhost:7126'), 'https://example.test/a');
  });

  it('解析 ApiResponse 信封与直接数据，缺字段返回 null', () => {
    assert.deepEqual(
      readSharePayload(
        { code: 0, data: { url: '/Admin/User?q=a&token=t', expire: '2026-12-22T00:00:00', token: 't' } },
        'http://localhost:7126',
      ),
      { url: 'http://localhost:7126/Admin/User?q=a&token=t', expire: '2026-12-22T00:00:00', token: 't' },
    );
    assert.equal(readSharePayload({ data: { url: '/a' } }), null);
    assert.equal(readSharePayload(null), null);
  });
});
