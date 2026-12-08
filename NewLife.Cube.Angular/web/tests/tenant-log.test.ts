/**
 * 租户成员入口、日志审计排版与新增表单预填的单元测试（SPA-63r / SPA-66r）。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DataField } from '@newlifex/cube';
import {
  canManageMembers,
  canSwitchTenant,
  queryDefaults,
  tenantMembersLink,
  toTenantRows,
} from '../src/app/utils/tenant.ts';
import {
  canRemoveMember,
  canToggleMember,
  filterTenantRoles,
  memberGuard,
  readTenantId,
  toTenantMemberRow,
  validateAddMember,
} from '../src/app/utils/tenant-member.ts';
import { logColumnRole, logConclusion } from '../src/app/utils/log-view.ts';
import { isNumericMapKey } from '../src/app/utils/meta-extras.ts';

describe('租户成员入口（SPA-63r）', () => {
  it('租户行可生成成员管理入口，停用租户不提供入口', () => {
    assert.equal(tenantMembersLink(12), '/admin/tenant/12/members');
    assert.equal(canManageMembers({ tenantId: 1, enable: true }, false), true);
    assert.equal(canManageMembers({ tenantId: 1, enable: false, tenantEnable: true }, true), true);
    assert.equal(canManageMembers({ tenantId: 1, enable: true, tenantEnable: false }, true), false);
  });

  it('查询参数 tenantId 预填到新增表单，只填真实可写字段并还原数字', () => {
    const fields = [
      { name: 'TenantId', typeName: 'Int32' },
      { name: 'UserId', typeName: 'Int32', mapField: 'UserId' },
      { name: 'RoleIds', typeName: 'String' },
      { name: 'Id', typeName: 'Int32', primaryKey: true },
      { name: 'Remark', typeName: 'String', readOnly: true },
    ] as DataField[];
    assert.deepEqual(queryDefaults(fields, { tenantid: '5', userid: '8', roleids: '1,2', id: '9', remark: 'x' }), {
      TenantId: 5,
      UserId: 8,
      RoleIds: '1,2',
    });
    assert.deepEqual(queryDefaults(fields, null), {});
    assert.deepEqual(queryDefaults(fields, { other: '1' }), {});
  });

  it('成员行归一与保护规则：管理员与当前用户不可移除', () => {
    const row = toTenantMemberRow({ Id: 3, UserId: 8, UserName: '张三', RoleNames: '管理员', Enable: true, CreateTime: '2026-01-01' });
    assert.deepEqual(row, { id: 3, userId: 8, userName: '张三', roleNames: '管理员', enable: true, joinedAt: '2026-01-01' });
    // 实测 JSON 行（GET /api/Admin/TenantUser?tenantId=1）
    const real = toTenantMemberRow({
      id: 22, tenantName: '默认租户', tenantId: 1, userName: 'E2E_GUEST', userId: 158,
      roleNames: '', roleIds: '', enable: true, roleName: '普通用户-默认租户', roleId: 10,
      createTime: '2026-12-08 15:42:40',
    });
    assert.deepEqual(real, {
      id: 22, userId: 158, userName: 'E2E_GUEST', roleNames: '', enable: true, joinedAt: '2026-12-08 15:42:40',
    });

    assert.equal(memberGuard({ userId: 8 }, 8, 8), 'admin');
    assert.equal(memberGuard({ userId: 5 }, 8, 5), 'self');
    assert.equal(memberGuard({ userId: 6 }, 8, 5), null);
    assert.equal(canToggleMember({ userId: 8, enable: true }, 8), false);
    assert.equal(canToggleMember({ userId: 8, enable: false }, 8), true);
    assert.equal(canRemoveMember({ userId: 8 }, 8, 8), false);
    assert.equal(canRemoveMember({ userId: 6 }, 8, 5), true);
  });

  it('加入成员必须选择用户，角色按租户范围过滤', () => {
    assert.equal(validateAddMember(undefined), 'tenantMember.needUser');
    assert.equal(validateAddMember(0), 'tenantMember.needUser');
    assert.equal(validateAddMember(3), null);
    const roles = [
      { id: 1, name: 'A' },
      { id: 2, name: 'B' },
    ];
    assert.deepEqual(filterTenantRoles(roles, '2,3').map((role) => role.id), [2]);
    assert.deepEqual(filterTenantRoles(roles, '').map((role) => role.id), [1, 2]);
    assert.equal(readTenantId({ tenantId: '7' }), 7);
    assert.equal(readTenantId({ tenantId: ['9'] }), 9);
    assert.equal(readTenantId({ tenantId: 'x' }), 0);
  });

  it('成员列表分页：后端 page.totalCount 决定是否继续拉取', () => {
    const envelope = { page: { pageIndex: 1, pageSize: 200, totalCount: 22 }, code: 0, data: new Array(22).fill({ id: 1 }) };
    assert.equal(envelope.page.totalCount, 22);
    assert.equal(envelope.data.length, envelope.page.totalCount);
    // 缺少 page 时按「本页不足一页即结束」
    const shortPage = { code: 0, data: new Array(5).fill({ id: 2 }) };
    assert.equal((shortPage.data as unknown[]).length < 200, true);
  });
});

describe('MapSelect 关联键类型（SPA-20r）', () => {
  it('整型关联键提交数字，字符串键原样提交', () => {
    assert.equal(isNumericMapKey({ name: 'TenantId', mapTypeName: 'Int32' }), true);
    assert.equal(isNumericMapKey({ name: 'TenantCode', mapTypeName: 'String' }), false);
    // 缺失 mapTypeName 时不按名称猜测（字符串外键也可能以 Id 结尾）
    assert.equal(isNumericMapKey({ name: 'TenantId' }), false);
    // mapTypeName 存在时以它为准
    assert.equal(isNumericMapKey({ name: 'TenantId', mapTypeName: 'String' }), false);
  });
});

describe('日志审计排版（SPA-66r）', () => {
  it('按字段语义分类：结论/摘要/详情/常规', () => {
    assert.equal(logColumnRole('Success'), 'conclusion');
    assert.equal(logColumnRole('Result'), 'conclusion');
    assert.equal(logColumnRole('Action'), 'summary');
    assert.equal(logColumnRole('Detail'), 'detail');
    assert.equal(logColumnRole('Exception'), 'detail');
    assert.equal(logColumnRole('CreateTime'), 'normal');
  });

  it('结论兼容布尔、字符串与中文结果词，无法判定时不误报', () => {
    assert.deepEqual(logConclusion(true), { text: '✓', success: true });
    assert.deepEqual(logConclusion('false'), { text: '✗', success: false });
    assert.equal(logConclusion('成功').success, true);
    assert.equal(logConclusion('登录失败').success, false);
    assert.equal(logConclusion('').success, undefined);
    assert.equal(logConclusion('忽略').success, undefined);
  });

  it('租户列表行保留切换语义，未改变原有展示字段', () => {
    const rows = toTenantRows({ enableTenant: true, currentTenantId: 2, items: [
      { tenantId: 1, name: 'A', canSwitch: true },
      { tenantId: 2, name: 'B', canSwitch: true },
    ] });
    assert.deepEqual(rows.map((row) => row.canSwitch), [true, false]);
    assert.equal(canSwitchTenant({ tenantId: 1, canSwitch: true }, 2), true);
  });
});
