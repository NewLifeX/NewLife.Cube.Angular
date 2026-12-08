/**
 * 租户成员管理纯逻辑（推荐指标 SPA-63r）。
 *
 * 数据来自 `/api/Admin/TenantUser`（成员关系）、`/api/Admin/Tenant/{id}`（租户，含 ManagerId）
 * 与 `/api/Admin/Role`（可选角色范围）。保护规则与后端 TenantMemberRules 保持一致：
 * 租户管理员（ManagerId）既不能停用也不能移除，自己也不能移除自己。
 */

/** 成员行（归一后） */
export interface TenantMemberRow {
  /** 成员关系编号（停用/移除用） */
  id: number;
  /** 用户编号 */
  userId: number;
  /** 用户显示名 */
  userName: string;
  /** 角色名称（已拼接） */
  roleNames: string;
  /** 是否启用 */
  enable: boolean;
  /** 加入时间 */
  joinedAt: string;
}

/** 角色选项 */
export interface TenantRoleOption {
  id: number;
  name: string;
}

/** 大小写不敏感取字段 */
function read(row: Record<string, unknown> | null | undefined, name: string): unknown {
  if (!row) return undefined;
  if (name in row) return row[name];
  const lower = name.toLowerCase();
  for (const key of Object.keys(row))
    if (key.toLowerCase() === lower) return row[key];
  return undefined;
}

/** 逗号分隔编号 → 数字数组 */
export function parseRoleIds(value: unknown): number[] {
  const text = value == null ? '' : String(value);
  return text
    .split(/[,\s]+/)
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item) && item > 0);
}

/** 解析查询参数中的租户编号，非法值返回 0 */
export function readTenantId(query: Record<string, unknown> | null | undefined): number {
  const raw = query?.['tenantId'] ?? query?.['tenantid'] ?? query?.['TenantId'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : 0;
}

/** 成员行归一 */
export function toTenantMemberRow(row: Record<string, unknown>): TenantMemberRow {
  const roleNames = read(row, 'roleNames');
  return {
    id: Number(read(row, 'id') ?? 0) || 0,
    userId: Number(read(row, 'userId') ?? 0) || 0,
    userName: String(read(row, 'userName') ?? read(row, 'name') ?? read(row, 'displayName') ?? ''),
    roleNames: Array.isArray(roleNames) ? roleNames.map(String).join(', ') : String(roleNames ?? ''),
    enable: read(row, 'enable') !== false && String(read(row, 'enable')) !== 'false',
    joinedAt: String(read(row, 'createTime') ?? read(row, 'joinedAt') ?? ''),
  };
}

/**
 * 成员操作保护。
 *
 * @param row 成员行
 * @param managerId 租户管理员用户编号
 * @param currentId 当前登录用户编号
 * @returns 'admin'=受保护管理员，'self'=当前用户，null=可操作
 */
export function memberGuard(
  row: Pick<TenantMemberRow, 'userId'>,
  managerId: number,
  currentId: number,
): 'admin' | 'self' | null {
  const userId = Number(row.userId ?? 0);
  if (managerId > 0 && userId === managerId) return 'admin';
  if (currentId > 0 && userId === currentId) return 'self';
  return null;
}

/** 是否允许停用/启用：管理员只能被启用（启用受保护管理员是安全的），不能停用 */
export function canToggleMember(row: Pick<TenantMemberRow, 'userId' | 'enable'>, managerId: number): boolean {
  if (memberGuard(row, managerId, 0) === 'admin' && row.enable) return false;
  return true;
}

/** 是否允许移除：管理员与自己都不可移除 */
export function canRemoveMember(
  row: Pick<TenantMemberRow, 'userId'>,
  managerId: number,
  currentId: number,
): boolean {
  return memberGuard(row, managerId, currentId) === null;
}

/**
 * 过滤可分配角色。
 *
 * 租户配置了角色范围（`roleIds`）时只保留范围内角色；未配置时全部可选。
 *
 * @param roles 全部角色
 * @param scope 租户角色范围（编号或逗号分隔字符串）
 * @returns 可选角色
 */
export function filterTenantRoles(roles: TenantRoleOption[], scope: unknown): TenantRoleOption[] {
  const allowed = parseRoleIds(Array.isArray(scope) ? scope.join(',') : scope);
  if (!allowed.length) return roles;
  const set = new Set(allowed);
  return roles.filter((role) => set.has(role.id));
}

/** 待加入成员的表单最小值：必须选择用户 */
export function validateAddMember(userId: number | undefined): string | null {
  if (!userId || !Number.isFinite(Number(userId)) || Number(userId) <= 0) return 'tenantMember.needUser';
  return null;
}
