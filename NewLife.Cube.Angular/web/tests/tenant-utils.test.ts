/**
 * 我的租户纯逻辑测试（node --test）。
 *
 * 覆盖：完整成员关系归一、当前租户与 canSwitch 判定、系统管理员入口，
 * 以及 SwitchTenant 必须用查询参数下发 tenantId=0 并清空旧租户头。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSwitchTenantRequest,
  canSwitchTenant,
  findCurrentTenant,
  normalizeTenantResult,
  resolveCurrentTenant,
  showSystemTenantConsole,
  tenantErrorMessage,
  tenantNameOf,
  toTenantRows,
} from '../src/app/utils/tenant.ts';

const payload = {
  enableTenant: true,
  currentTenantId: 1,
  isSystemAdmin: true,
  items: [
    {
      tenantId: 1,
      code: 't1',
      name: '租户一',
      enable: true,
      tenantEnable: true,
      roleNames: '管理员',
      joinTime: '2026-01-01T00:00:00',
      isCurrent: true,
      canSwitch: true,
    },
    {
      tenantId: 2,
      code: 't2',
      name: '租户二',
      enable: true,
      tenantEnable: true,
      roleNames: '访客',
      joinTime: '2026-02-01T00:00:00',
      isCurrent: false,
      canSwitch: true,
    },
    {
      tenantId: 3,
      code: 't3',
      name: '停用关系',
      enable: false,
      tenantEnable: true,
      isCurrent: false,
      // 系统管理员：成员关系停用但租户启用，TenantMembershipHelper 仍允许切换
      canSwitch: true,
    },
    {
      tenantId: 4,
      code: 't4',
      name: '停用租户',
      enable: true,
      tenantEnable: false,
      isCurrent: false,
      canSwitch: false,
    },
  ],
};

describe('我的租户数据归一', () => {
  it('保留全部成员关系并计算当前租户、启用状态与可切换权限', () => {
    const result = normalizeTenantResult(payload);
    const rows = toTenantRows(result);

    assert.equal(rows.length, 4);
    assert.equal(result.currentTenantId, 1);
    assert.equal(rows[0].isCurrent, true);
    assert.equal(rows[0].canSwitch, false, '当前租户不应出现切换按钮');
    assert.equal(rows[0].joinTimeText, '2026-01-01 00:00:00');
    assert.equal(rows[1].isCurrent, false);
    assert.equal(rows[1].canSwitch, true);
    assert.equal(rows[2].enabled, false);
    assert.equal(rows[2].canSwitch, true, '系统管理员在租户启用时仍可切换停用的成员关系');
    assert.equal(rows[3].enabled, false);
    assert.equal(rows[3].canSwitch, false, '租户停用时不可切换');
  });

  it('缺失集合与当前编号时安全退化', () => {
    const result = normalizeTenantResult({ enableTenant: false } as never);
    assert.deepEqual(result.items, []);
    assert.equal(result.currentTenantId, 0);
    assert.equal(result.isSystemAdmin, false);
    assert.equal(findCurrentTenant(result), null);
  });

  it('当前租户可按编号回退匹配，名称按名称→编码→编号回退', () => {
    assert.equal(canSwitchTenant({ tenantId: 1, canSwitch: true }, 1), false);
    assert.equal(canSwitchTenant({ tenantId: 2, canSwitch: true }, 1), true);
    assert.equal(tenantNameOf({ tenantId: 9, code: 'c9' }), 'c9');
    assert.equal(tenantNameOf({ tenantId: 9 }), '#9');
  });
});

describe('当前租户展示', () => {
  it('成员关系缺失时回退 /Auth/Info 的 tenantName 与 tenantCode', () => {
    const result = normalizeTenantResult({
      ...payload,
      currentTenantId: 99,
      items: payload.items.map((item) => ({ ...item, isCurrent: false })),
    });
    const current = resolveCurrentTenant(result, { tenantId: 99, tenantName: '非成员租户', tenantCode: 'ext' });
    assert.equal(current.name, '非成员租户');
    assert.equal(current.code, 'ext');
    assert.equal(current.isAdminConsole, false);
  });

  it('当前成员关系存在时优先使用成员名称', () => {
    const current = resolveCurrentTenant(normalizeTenantResult(payload), { tenantId: 1, tenantName: '旧名称' });
    assert.equal(current.name, '租户一');
  });

  it('管理后台返回空名称并标记管理后台', () => {
    const result = normalizeTenantResult({
      ...payload,
      currentTenantId: 0,
      items: payload.items.map((item) => ({ ...item, isCurrent: false })),
    });
    const current = resolveCurrentTenant(result, { tenantId: 0, isSystemAdmin: true });
    assert.equal(current.isAdminConsole, true);
    assert.equal(current.name, '');
  });
});

describe('系统管理员返回管理后台', () => {
  it('系统管理员处于租户内时显示入口', () => {
    assert.equal(showSystemTenantConsole(normalizeTenantResult(payload)), true);
  });

  it('已在管理后台或非系统管理员时不显示入口', () => {
    assert.equal(showSystemTenantConsole(normalizeTenantResult({ ...payload, currentTenantId: 0 })), false);
    assert.equal(showSystemTenantConsole(normalizeTenantResult({ ...payload, isSystemAdmin: false })), false);
    assert.equal(showSystemTenantConsole(normalizeTenantResult({ ...payload, enableTenant: false })), false);
  });
});

describe('SwitchTenant 请求契约', () => {
  it('tenantId=0 原样保留并通过查询参数下发', () => {
    const request = buildSwitchTenantRequest(0);
    assert.equal(request.params.tenantId, 0);
    assert.equal(request.headers['X-Tenant'], '');
    assert.equal(request.headers['X-Tenant-Id'], '');
  });

  it('非零编号同样走查询参数并清空旧租户头', () => {
    const request = buildSwitchTenantRequest(42);
    assert.deepEqual(request.params, { tenantId: 42 });
    assert.deepEqual(request.headers, { 'X-Tenant': '', 'X-Tenant-Id': '' });
  });

  it('非法编号直接拒绝，避免误切到管理后台', () => {
    assert.throws(() => buildSwitchTenantRequest(-1), RangeError);
    assert.throws(() => buildSwitchTenantRequest(1.5), RangeError);
  });
});

describe('租户错误消息', () => {
  it('优先使用服务端业务消息', () => {
    const error = { name: 'ApiError', code: 500, message: '只能进入系统管理员所属租户' };
    assert.equal(tenantErrorMessage(error, '切换租户失败'), '只能进入系统管理员所属租户');
    assert.equal(tenantErrorMessage({ response: { data: { message: '租户不存在' } } }, '切换租户失败'), '租户不存在');
  });

  it('网络/HTTP 通用错误回退本地文案', () => {
    assert.equal(tenantErrorMessage(new Error('Request failed with status code 500'), '切换租户失败'), '切换租户失败');
    assert.equal(tenantErrorMessage(new Error('Network Error'), '切换租户失败'), '切换租户失败');
  });
});
