/**
 * 我的租户（/Auth/Tenants）数据归一与切换请求构造。
 *
 * 后端 SwitchTenant(Int32 tenantId) 是简单参数，按查询字符串绑定；tenantId=0
 * 是合法的“管理后台”值。站点请求层默认会附加登录时保存的 X-Tenant 租户编码，
 * 该请求头在服务端优先于查询参数与 Cookie，因此切换请求必须显式清空。
 */

import type { DataField } from '@newlifex/cube';
import { isNumericType } from './search.ts';
import { formatDateTime } from './format.ts';

/** 租户成员关系（对齐 /Auth/Tenants 的 items） */
export interface TenantMembership {
  /** 租户编号 */
  tenantId: number;
  /** 成员关系编号（部分响应下发；停用/移除成员关系时使用） */
  id?: number;
  /** 成员用户编号（部分响应下发；判断「自己」时使用） */
  userId?: number;
  /** 租户编码 */
  code?: string;
  /** 租户名称 */
  name?: string;
  /** 成员关系是否启用 */
  enable?: boolean;
  /** 租户是否启用 */
  tenantEnable?: boolean;
  /** 租户内角色名称 */
  roleNames?: string;
  /** 加入时间 */
  joinTime?: string;
  /** 是否当前租户（后端已按当前上下文计算） */
  isCurrent?: boolean;
  /** 是否允许切换（后端已综合成员与租户状态计算） */
  canSwitch?: boolean;
}

/** /Auth/Tenants 响应 */
export interface TenantMembershipResult {
  /** 是否启用多租户 */
  enableTenant: boolean;
  /** 当前租户编号。0=管理后台 */
  currentTenantId?: number;
  /** 租户模式。0=未设置，1=管理后台，2=租户 */
  tenantMode?: number;
  /** 是否系统管理员 */
  isSystemAdmin?: boolean;
  /** 全部成员关系（含停用关系与停用租户） */
  items: TenantMembership[];
}

/** 页面展示行：在成员关系上补齐状态与格式化文本 */
export interface TenantRow extends TenantMembership {
  /** 成员关系与租户同时启用 */
  enabled: boolean;
  /** 是否当前租户 */
  isCurrent: boolean;
  /** 当前行是否可切换（已排除当前租户） */
  canSwitch: boolean;
  /** 加入时间文本 */
  joinTimeText: string;
}

/** 切换请求：查询参数携带 tenantId，并清空可能残留的旧租户头 */
export interface TenantSwitchRequest {
  params: { tenantId: number };
  headers: Record<string, string>;
}

/** 判定当前租户。显式 isCurrent 优先，其次比较编号 */
export function isCurrentTenant(item: TenantMembership, currentTenantId?: number): boolean {
  if (item.isCurrent === true) return true;
  const current = Number(currentTenantId ?? 0);
  return current > 0 && item.tenantId === current;
}

/** 成员关系与租户是否同时启用（缺省字段按启用处理，兼容旧响应） */
export function isMembershipEnabled(item: TenantMembership): boolean {
  return item.enable !== false && item.tenantEnable !== false;
}

/** 是否可切换：当前租户不可切换，且后端 canSwitch 必须为 true */
export function canSwitchTenant(item: TenantMembership, currentTenantId?: number): boolean {
  return !isCurrentTenant(item, currentTenantId) && item.canSwitch === true;
}

/** 租户显示名称：名称 → 编码 → #编号 */
export function tenantNameOf(item: TenantMembership): string {
  return item.name || item.code || `#${item.tenantId}`;
}

/** 归一化 /Auth/Tenants 响应，容忍空数据与缺失集合 */
export function normalizeTenantResult(value?: TenantMembershipResult | null): TenantMembershipResult {
  const current = Number(value?.currentTenantId ?? 0);
  return {
    enableTenant: value?.enableTenant === true,
    currentTenantId: Number.isFinite(current) && current > 0 ? current : 0,
    tenantMode: Number(value?.tenantMode ?? 0) || 0,
    isSystemAdmin: value?.isSystemAdmin === true,
    items: Array.isArray(value?.items) ? value.items : [],
  };
}

/** 转为页面展示行 */
export function toTenantRows(value?: TenantMembershipResult | null): TenantRow[] {
  const data = normalizeTenantResult(value);
  return data.items.map((item) => ({
    ...item,
    enabled: isMembershipEnabled(item),
    isCurrent: isCurrentTenant(item, data.currentTenantId),
    canSwitch: canSwitchTenant(item, data.currentTenantId),
    joinTimeText: formatDateTime(item.joinTime) || '-',
  }));
}

/** 成员关系入口：系统管理员与租户管理员都可进入租户成员页；停用的租户不提供入口 */
export function canManageMembers(row: TenantMembership, isSystemAdmin = false): boolean {
  if (row.tenantEnable === false) return false;
  return isSystemAdmin || row.enable !== false;
}

/** 成员页地址：`/admin/tenant/:id/members`（租户列表行的「成员」入口） */
export function tenantMembersLink(tenantId: number): string {
  return `/admin/tenant/${Number(tenantId) || 0}/members`;
}

/**
 * 新增表单的查询参数预填。
 *
 * 从租户列表带 `tenantId` 进入租户关系新增页时，用查询参数预填关联字段；
 * 只填表单中真实存在且可写的字段，避免把无关参数混进提交体。
 *
 * @param fields 表单字段
 * @param query 路由查询参数
 * @returns 字段名 → 预填值
 */
export function queryDefaults(fields: DataField[], query: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (!query) return patch;

  const lower = new Map(Object.entries(query).map(([key, value]) => [key.toLowerCase(), value]));
  for (const field of fields) {
    if (field.readOnly || field.primaryKey) continue;
    const raw = lower.get(field.name.toLowerCase());
    if (raw === undefined || raw === null || raw === '') continue;
    const value = Array.isArray(raw) ? raw.join(',') : raw;
    // 数值 / 外键字段还原为数字，避免后端反序列化失败
    if (isNumericType(field) || field.mapField) {
      const number = Number(value);
      if (Number.isFinite(number) && String(value).trim() !== '') {
        patch[field.name] = number;
        continue;
      }
    }
    patch[field.name] = value;
  }
  return patch;
}

/** 系统管理员在租户内时显示“返回管理后台”入口 */
export function showSystemTenantConsole(value?: TenantMembershipResult | null): boolean {
  if (value?.enableTenant !== true || value.isSystemAdmin !== true) return false;
  return Number(value.currentTenantId ?? 0) !== 0;
}

/** 当前租户的成员关系；管理后台或未匹配时返回 null */
export function findCurrentTenant(value?: TenantMembershipResult | null): TenantMembership | null {
  if (!value) return null;
  const current = Number(value.currentTenantId ?? 0);
  return value.items.find((item) => isCurrentTenant(item, current)) ?? null;
}

/** 当前租户展示信息。成员关系缺失时回退 /Auth/Info 的 tenantName/tenantCode */
export interface TenantCurrentView {
  name: string;
  code: string;
  isAdminConsole: boolean;
}

/** /Auth/Info 中与本功能相关的用户字段 */
export interface TenantUserLike {
  tenantId?: number;
  tenantName?: string;
  tenantCode?: string;
  isSystemAdmin?: boolean;
}

/**
 * 解析当前租户名称。
 *
 * 系统管理员可进入本人不是成员的租户，此时 /Auth/Tenants 的 items 中没有对应关系，
 * 必须回退 /Auth/Info 的 tenantName（其次 tenantCode），不能显示 '-'。
 */
export function resolveCurrentTenant(value?: TenantMembershipResult | null, user?: TenantUserLike | null): TenantCurrentView {
  const item = findCurrentTenant(value);
  if (item) return { name: tenantNameOf(item), code: item.code || '', isAdminConsole: false };

  const current = value?.currentTenantId != null ? Number(value.currentTenantId) : Number(user?.tenantId ?? 0);
  if (current === 0) return { name: '', code: '', isAdminConsole: true };

  return {
    name: user?.tenantName || user?.tenantCode || `#${current}`,
    code: user?.tenantCode || '',
    isAdminConsole: false,
  };
}

/**
 * 构造切换请求。
 *
 * tenantId=0 必须原样保留；清空 X-Tenant/X-Tenant-Id，避免登录时保存的旧租户头
 * 在服务端优先于查询参数，导致 Cookie 已写入新租户但本次请求仍按旧租户执行。
 */
export function buildSwitchTenantRequest(tenantId: number): TenantSwitchRequest {
  if (!Number.isInteger(tenantId) || tenantId < 0) throw new RangeError(`Invalid tenantId: ${tenantId}`);
  return {
    params: { tenantId },
    headers: { 'X-Tenant': '', 'X-Tenant-Id': '' },
  };
}

/** 从业务错误、HTTP 错误或通用异常中提取用户可读消息 */
export function tenantErrorMessage(error: unknown, fallback: string): string {
  const responseMessage = (error as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  if (typeof responseMessage === 'string' && responseMessage.trim()) return responseMessage;

  const apiError = error as { name?: unknown; message?: unknown } | null;
  if (apiError?.name === 'ApiError' && typeof apiError.message === 'string' && apiError.message.trim()) return apiError.message;

  if (error instanceof Error) {
    const message = error.message.trim();
    if (message && !/status code|network error|failed to fetch/i.test(message)) return message;
  }
  return fallback;
}
