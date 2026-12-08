/**
 * 权限整菜单快捷操作（推荐指标 SPA-49r）。
 *
 * 后端 `/Admin/Role/PermissionTree` 在租户管理员场景返回 `restricted=true`，
 * 此时只能改动自己拥有的权限位（即后端下发的 flags 已裁剪，只含可授权的位）。
 * 「全部权限」是勾选整个菜单可授权的所有位，「只读权限」只保留查看位，「清空权限」全部取消。
 */

import { PERMISSION_FLAGS, type PermissionEditNode } from './permission-tree.ts';

/** 批量操作类型 */
export type PermissionBatch = 'all' | 'read' | 'none';

/** 只读权限位：查看 */
export const READ_ONLY_FLAGS: readonly number[] = [0x01];

/** 节点可授权的权限位（受限模式下后端只下发自己拥有的位，因此这里天然受限） */
export function grantableFlags(node: PermissionEditNode): { value: number; name: string }[] {
  return node.flags?.length ? node.flags : [...PERMISSION_FLAGS];
}

/**
 * 计算某节点在某批量操作下的目标掩码。
 *
 * 只动节点可授权的位；受限模式不会越过后端下发的 flags，因此不会越权。
 * 受限模式下「清空权限」同样只清自己拥有的位，系统管理员授予的其它位保持不变。
 *
 * @param node 节点
 * @param kind 批量操作
 * @param restricted 是否受限（租户管理员）
 * @returns 目标掩码
 */
export function batchMask(node: PermissionEditNode, kind: PermissionBatch, restricted = false): number {
  const flags = grantableFlags(node);
  // 受限模式下「自己拥有的位」取当前勾选状态，而不是节点初始 granted，
  // 否则连续批量操作会用旧快照覆盖上一次的改动
  const owned = restricted ? node.mask : 0;
  if (kind === 'none') return restricted ? owned : 0;

  let mask = 0;
  for (const flag of flags) {
    // 受限模式只能改动自己拥有的权限位；后端已裁剪 flags，这里再按 granted 兜底
    if (restricted && (owned & flag.value) === 0) continue;
    if (kind === 'all') mask |= flag.value;
    else if (kind === 'read' && READ_ONLY_FLAGS.includes(flag.value)) mask |= flag.value;
  }
  // 受限模式下，自己无权调整的位（不在 flags 内）保持原样
  return restricted ? (node.mask & ~omittableMask(node)) | mask : mask;
}

/** 受限模式下可调整的位集合（即后端下发的 flags） */
function omittableMask(node: PermissionEditNode): number {
  return grantableFlags(node).reduce((sum, flag) => sum | flag.value, 0);
}

/**
 * 对整个菜单树应用批量操作。
 *
 * 同时作用于菜单本身与全部后代（整菜单快捷操作），逐层按节点**当前** mask 计算
 * 目标值（受限模式据此判断可调整的位），返回深拷贝以触发变更检测。
 *
 * @param nodes 根节点
 * @param kind 批量操作
 * @param restricted 是否受限
 * @returns 新树
 */
export function applyPermissionBatch(
  nodes: PermissionEditNode[],
  kind: PermissionBatch,
  restricted = false,
): PermissionEditNode[] {
  const walk = (items: PermissionEditNode[]): PermissionEditNode[] =>
    items.map((node) => ({
      ...node,
      mask: batchMask(node, kind, restricted),
      children: walk(node.children),
    }));
  return walk(nodes);
}

/**
 * 「只读权限」是否可用。
 *
 * 若节点可授权位里根本没有查看位，该操作无意义，按钮应禁用。
 *
 * @param nodes 根节点
 * @returns 是否存在可授权的查看位
 */
export function canGrantReadOnly(nodes: PermissionEditNode[]): boolean {
  const walk = (items: PermissionEditNode[]): boolean =>
    items.some(
      (node) => grantableFlags(node).some((flag) => READ_ONLY_FLAGS.includes(flag.value)) || walk(node.children),
    );
  return walk(nodes);
}
