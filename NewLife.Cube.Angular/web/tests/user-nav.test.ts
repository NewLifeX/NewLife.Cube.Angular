/**
 * 用户导航（UserNav）纯逻辑单元测试。
 *
 * 覆盖目标编号解析、本人账户与管理员上下文、非管理员隐藏、enableTenant 开关、
 * 激活态、链接查询参数与普通页面隐藏条件。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildUserNavModel,
  parseUserId,
  resolveAccountKey,
  resolveTargetUserId,
  resolveUserRouteKey,
} from '../src/app/utils/user-nav.ts';

describe('用户导航：目标编号解析', () => {
  it('接受十进制正整数并兼容查询数组首项', () => {
    assert.equal(parseUserId(42), 42);
    assert.equal(parseUserId('42'), 42);
    assert.equal(parseUserId('  42  '), 42);
    assert.equal(parseUserId(['42', '99']), 42);
  });

  it('拒绝零、负数、小数、科学计数法、十六进制和夹带字符', () => {
    for (const value of [0, -1, 1.5, '', '0', '-1', '1.5', '1e2', '0x2a', '42abc', 'abc', null, undefined, {}, true]) {
      assert.equal(parseUserId(value), 0, `应拒绝 ${String(value)}`);
    }
    assert.equal(parseUserId('9007199254740993'), 0);
  });

  it('目标编号只识别 Detail / Edit，且优先级依次为 params、路径、userId、Id/id', () => {
    assert.equal(
      resolveTargetUserId({ path: '/Admin/User/Detail', query: { userId: '41', Id: '42' }, params: { id: '40' } }),
      40,
    );
    assert.equal(resolveTargetUserId({ path: '/Admin/User/Detail/42', query: { userId: '41' } }), 42);
    assert.equal(resolveTargetUserId({ path: '/Admin/User/Edit/43', query: { userId: '41' } }), 43);
    assert.equal(resolveTargetUserId({ path: '/Admin/User/Detail', query: { userId: '41', Id: '42' } }), 41);
    assert.equal(resolveTargetUserId({ path: '/Admin/User/Detail', query: { Id: '42' } }), 42);
    assert.equal(resolveTargetUserId({ path: '/Admin/User/Edit', query: { id: '43' } }), 43);
    // 关联列表页里的普通记录 id 不是目标用户编号
    assert.equal(resolveTargetUserId({ path: '/Admin/UserConnect', query: { id: '99' } }), 0);
    assert.equal(resolveTargetUserId({ path: '/Admin/UserConnect', query: { userId: '42', pageIndex: '3' } }), 42);
  });
});

describe('用户导航：路径识别', () => {
  it('识别本人三个账户路径并容忍尾斜杠、大小写与连字符差异', () => {
    assert.equal(resolveAccountKey('/profile'), 'profile');
    assert.equal(resolveAccountKey('/Profile/'), 'profile');
    assert.equal(resolveAccountKey('/profile/security'), 'security');
    assert.equal(resolveAccountKey('/profile/tenants/'), 'tenants');
    assert.equal(resolveAccountKey('/profile/unknown'), null);
  });

  it('识别用户详情、编辑和五个关联列表', () => {
    assert.equal(resolveUserRouteKey('/Admin/User/Detail'), 'basic');
    assert.equal(resolveUserRouteKey('/admin/user-detail/42'), 'basic');
    assert.equal(resolveUserRouteKey('/Admin/User/Detail/42'), 'basic');
    assert.equal(resolveUserRouteKey('/Admin/User/Edit'), 'basic');
    assert.equal(resolveUserRouteKey('/Admin/UserConnect'), 'binds');
    assert.equal(resolveUserRouteKey('/Admin/UserToken'), 'tokens');
    assert.equal(resolveUserRouteKey('/Admin/OAuthLog'), 'oauth');
    assert.equal(resolveUserRouteKey('/Admin/Log'), 'logs');
    assert.equal(resolveUserRouteKey('/Admin/NotificationRecord'), 'notices');
    assert.equal(resolveUserRouteKey('/admin/user-token'), 'tokens');
  });
});

describe('用户导航：本人账户上下文', () => {
  it('关闭多租户时只有资料与账号安全，并正确激活安全页', () => {
    const model = buildUserNavModel({ path: '/profile/security', enableTenant: false });
    assert.ok(model);
    assert.equal(model.kind, 'account');
    assert.equal(model.targetId, 0);
    assert.deepEqual(model.items.map((item) => item.key), ['profile', 'security']);
    assert.deepEqual(model.items.map((item) => item.path), ['/profile', '/profile/security']);
    assert.deepEqual(model.items.map((item) => item.active), [false, true]);
    assert.ok(model.items.every((item) => Object.keys(item.query).length === 0));
  });

  it('开启多租户时增加我的租户，并在租户页保持激活且不因开关未就绪而消失', () => {
    const enabled = buildUserNavModel({ path: '/profile', enableTenant: true });
    assert.ok(enabled);
    assert.deepEqual(enabled.items.map((item) => item.key), ['profile', 'security', 'tenants']);
    assert.equal(enabled.items[0].active, true);

    const tenants = buildUserNavModel({ path: '/profile/tenants', enableTenant: false });
    assert.ok(tenants);
    assert.deepEqual(tenants.items.map((item) => item.key), ['profile', 'security', 'tenants']);
    assert.equal(tenants.items[2].active, true);
    assert.equal(tenants.items.filter((item) => item.active).length, 1);
  });

  it('普通页面不生成本人账户导航', () => {
    assert.equal(buildUserNavModel({ path: '/home', enableTenant: true }), null);
    assert.equal(buildUserNavModel({ path: '/notify', enableTenant: true }), null);
    assert.equal(buildUserNavModel({ path: '/Admin/User', isSystemAdmin: true }), null);
  });
});

describe('用户导航：管理员查看目标用户', () => {
  it('管理员从 Detail?Id= 得到六项链接，目标编号和固定 channel 正确', () => {
    const model = buildUserNavModel({ path: '/Admin/User/Detail', query: { Id: '42' }, isSystemAdmin: true });
    assert.ok(model);
    assert.equal(model.kind, 'user');
    assert.equal(model.targetId, 42);
    assert.deepEqual(model.items.map((item) => item.key), ['basic', 'binds', 'tokens', 'oauth', 'logs', 'notices']);
    assert.deepEqual(model.items.map((item) => item.path), [
      '/Admin/User/Detail',
      '/Admin/UserConnect',
      '/Admin/UserToken',
      '/Admin/OAuthLog',
      '/Admin/Log',
      '/Admin/NotificationRecord',
    ]);
    assert.deepEqual(model.items[0].query, { Id: '42' });
    for (const item of model.items.slice(1)) assert.equal(item.query['userId'], '42');
    assert.deepEqual(model.items[5].query, { userId: '42', channel: 'InApp' });
    assert.deepEqual(model.items.map((item) => item.active), [true, false, false, false, false, false]);
  });

  it('Edit 路径激活资料详情；关联页只保留目标查询，不带普通记录 id 或分页', () => {
    const edit = buildUserNavModel({ path: '/Admin/User/Edit', query: { Id: '42' }, isSystemAdmin: true });
    assert.ok(edit);
    assert.equal(edit.items[0].active, true);
    assert.equal(edit.items.filter((item) => item.active).length, 1);

    const binds = buildUserNavModel({
      path: '/Admin/UserConnect',
      query: { userId: '42', id: '999', pageIndex: '3', keyword: 'chen' },
      isSystemAdmin: true,
    });
    assert.ok(binds);
    assert.equal(binds.items[1].active, true);
    assert.deepEqual(binds.items[1].query, { userId: '42' });
    assert.ok(binds.items.every((item) => !('pageIndex' in item.query) && !('keyword' in item.query)));
  });

  it('通知记录、OAuth、操作日志与令牌页分别激活对应项并保留 userId', () => {
    for (const [path, key] of [
      ['/Admin/NotificationRecord', 'notices'],
      ['/Admin/OAuthLog', 'oauth'],
      ['/Admin/Log', 'logs'],
      ['/Admin/UserToken', 'tokens'],
    ] as const) {
      const model = buildUserNavModel({ path, query: { userId: '7' }, isSystemAdmin: true });
      assert.ok(model, path);
      assert.equal(model.items.find((item) => item.active)?.key, key);
      assert.ok(model.items.every((item) => item.query[item.key === 'basic' ? 'Id' : 'userId'] === '7'));
    }
  });

  it('非系统管理员、缺少身份或目标无效时永不生成他人上下文', () => {
    assert.equal(buildUserNavModel({ path: '/Admin/User/Detail', query: { Id: '42' } }), null);
    assert.equal(
      buildUserNavModel({ path: '/Admin/User/Detail', query: { Id: '42' }, isSystemAdmin: false }),
      null,
    );
    assert.equal(
      buildUserNavModel({ path: '/Admin/User/Detail', isSystemAdmin: true }),
      null,
    );
    // userId 对所有用户相关路由都有效（关联列表只有这个来源）
    assert.equal(
      buildUserNavModel({ path: '/Admin/User/Detail', query: { userId: '42' }, isSystemAdmin: true })?.targetId,
      42,
    );
    for (const Id of ['0', '-1', '1.5', '1e2', '42abc']) {
      assert.equal(
        buildUserNavModel({ path: '/Admin/User/Detail', query: { Id }, isSystemAdmin: true }),
        null,
        `应拒绝目标 ${Id}`,
      );
    }
  });

  it('支持 /Detail/:id 风格和 /Edit/:id，且普通实体页不生成用户导航', () => {
    const detail = buildUserNavModel({ path: '/Admin/User/Detail/1088', isSystemAdmin: true });
    assert.ok(detail);
    assert.equal(detail.targetId, 1088);
    assert.equal(detail.items[0].query['Id'], '1088');
    const edit = buildUserNavModel({ path: '/Admin/User/Edit/1088', isSystemAdmin: true });
    assert.equal(edit?.items[0].active, true);
    assert.equal(buildUserNavModel({ path: '/Admin/UserToken', isSystemAdmin: true }), null);
    assert.equal(buildUserNavModel({ path: '/Admin/User', query: { userId: '42' }, isSystemAdmin: true }), null);
  });
});
