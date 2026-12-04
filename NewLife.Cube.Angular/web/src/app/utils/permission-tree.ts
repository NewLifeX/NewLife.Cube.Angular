/**
 * 角色权限树：权限位计算、父子联动与保存串构建。
 *
 * 后端 `/api/Admin/Role/PermissionTree` 返回 `{ role, tree:[{ id, name, displayName,
 * flags:[{value,name}], granted:number, children:[] }] }`，`granted` 是权限位掩码；
 * `/SavePermission` 接收 `permission = "资源Id#掩码,资源Id#掩码"`。
 */

/** 权限位（与后端 PermissionFlags 对齐） */
export const PERMISSION_FLAGS = [
  { value: 0x01, name: '查看', key: 'permission.flagView' },
  { value: 0x02, name: '新增', key: 'permission.flagAdd' },
  { value: 0x04, name: '修改', key: 'permission.flagUpdate' },
  { value: 0x08, name: '删除', key: 'permission.flagDelete' },
  { value: 0x10, name: '审批', key: 'permission.flagApprove' },
  { value: 0x20, name: '导出', key: 'permission.flagExport' },
] as const;

/** 权限树节点（后端结构） */
export interface PermissionNode {
  id: number;
  name: string;
  displayName: string;
  flags: { value: number; name: string }[];
  /** 已授权位掩码 */
  granted: number;
  children: PermissionNode[];
}

/** 权限树响应 */
export interface PermissionTreeResponse {
  role?: { id: number; name: string };
  tree?: PermissionNode[];
}

/** 前端编辑节点 */
export interface PermissionEditNode extends Omit<PermissionNode, 'children'> {
  children: PermissionEditNode[];
  /** 父节点编号 */
  parentId: number;
  /** 当前勾选位 */
  mask: number;
  /** 层级 */
  depth: number;
}

/** 归一化 granted：数字、字符串、数组（旧版可能下发位名称） */
export function normalizeGranted(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
    let mask = 0;
    for (const flag of PERMISSION_FLAGS) {
      if (value.toLowerCase().includes(flag.name.toLowerCase())) mask |= flag.value;
    }
    return mask;
  }
  if (Array.isArray(value)) {
    let mask = 0;
    for (const item of value) {
      if (typeof item === 'number') mask |= item;
      else if (typeof item === 'string') {
        const n = Number(item);
        if (Number.isFinite(n)) mask |= n;
      }
    }
    return mask;
  }
  return 0;
}

/** 展平权限树并复制编辑状态 */
export function flattenPermissionTree(
  nodes: PermissionNode[] | null | undefined,
  parentId = 0,
  depth = 0,
): PermissionEditNode[] {
  const result: PermissionEditNode[] = [];
  for (const node of nodes ?? []) {
    const children = flattenPermissionTree(node.children, node.id, depth + 1);
    result.push({
      id: node.id,
      name: node.name,
      displayName: node.displayName || node.name,
      flags: node.flags?.length ? node.flags : [...PERMISSION_FLAGS],
      granted: normalizeGranted(node.granted),
      mask: normalizeGranted(node.granted),
      parentId,
      depth,
      children,
    });
    result.push(...children);
  }
  return result;
}

/** 后端树 → 可编辑的嵌套根节点（保留层级与父子引用） */
export function buildPermissionTree(
  nodes: PermissionNode[] | null | undefined,
  parentId = 0,
  depth = 0,
): PermissionEditNode[] {
  return (nodes ?? []).map((node) => ({
    id: node.id,
    name: node.name,
    displayName: node.displayName || node.name,
    flags: node.flags?.length ? node.flags : [...PERMISSION_FLAGS],
    granted: normalizeGranted(node.granted),
    mask: normalizeGranted(node.granted),
    parentId,
    depth,
    children: buildPermissionTree(node.children, node.id, depth + 1),
  }));
}

/** 构建 id → 节点索引（递归包含后代） */
export function indexPermissionNodes(nodes: PermissionEditNode[]): Map<number, PermissionEditNode> {
  const map = new Map<number, PermissionEditNode>();
  const walk = (items: PermissionEditNode[]) => {
    for (const item of items) {
      map.set(item.id, item);
      walk(item.children);
    }
  };
  walk(nodes);
  return map;
}

/** 某节点的后代编号 */
export function descendantIds(node: PermissionEditNode): number[] {
  const ids: number[] = [];
  const walk = (items: PermissionEditNode[]) => {
    for (const item of items) {
      ids.push(item.id);
      walk(item.children);
    }
  };
  walk(node.children);
  return ids;
}

/** 是否叶子节点 */
export function isLeaf(node: PermissionEditNode): boolean {
  return !node.children.length;
}

/**
 * 切换某节点某权限位。
 *
 * 勾选父节点时同步勾选全部后代；取消父节点时同步取消全部后代。
 * 子节点全部取消后父节点对应位也取消，任一子节点勾选则父节点补上该位。
 */
export function togglePermission(
  nodes: PermissionEditNode[],
  nodeId: number,
  flagValue: number,
  checked: boolean,
): PermissionEditNode[] {
  const byId = indexPermissionNodes(nodes);
  const target = byId.get(nodeId);
  if (!target) return nodes;

  const apply = (node: PermissionEditNode, value: boolean) => {
    node.mask = value ? node.mask | flagValue : node.mask & ~flagValue;
    for (const child of node.children) apply(child, value);
  };
  apply(target, checked);

  // 自底向上修正祖先：子节点有该位则祖先补上，全部没有则祖先取消
  let parentId = target.parentId;
  while (parentId) {
    const parent = byId.get(parentId);
    if (!parent) break;
    const descendants = descendantIds(parent).map((id) => byId.get(id)).filter((item): item is PermissionEditNode => !!item);
    const any = descendants.some((item) => (item.mask & flagValue) !== 0);
    parent.mask = any ? parent.mask | flagValue : parent.mask & ~flagValue;
    parentId = parent.parentId;
  }

  // 返回深拷贝，触发变更检测
  return nodes.map((node) => cloneNode(node));
}

/** 深拷贝节点（保留父子关系） */
function cloneNode(node: PermissionEditNode): PermissionEditNode {
  return { ...node, children: node.children.map(cloneNode) };
}

/** 节点勾选状态：全选 / 半选 / 未选 */
export function nodeCheckState(node: PermissionEditNode, flagValue: number): 'checked' | 'indeterminate' | 'unchecked' {
  const self = (node.mask & flagValue) !== 0;
  const children = node.children.map((item) => nodeCheckState(item, flagValue));
  if (self && (isLeaf(node) || children.every((state) => state === 'checked'))) return 'checked';
  if (self || children.some((state) => state !== 'unchecked')) return 'indeterminate';
  return 'unchecked';
}

/** 是否有任何授权 */
export function hasAnyPermission(nodes: PermissionEditNode[]): boolean {
  return nodes.some((node) => node.mask !== 0 || hasAnyPermission(node.children));
}

/** 授权节点数（掩码非 0） */
export function countGrantedNodes(nodes: PermissionEditNode[]): number {
  return nodes.reduce((sum, node) => sum + (node.mask ? 1 : 0) + countGrantedNodes(node.children), 0);
}

/** 构建保存串 `1#3,2#8`（递归包含后代，跳过 0） */
export function buildPermissionString(nodes: PermissionEditNode[]): string {
  const parts: string[] = [];
  const walk = (items: PermissionEditNode[]) => {
    for (const node of items) {
      if (node.mask !== 0) parts.push(`${node.id}#${node.mask}`);
      walk(node.children);
    }
  };
  walk(nodes);
  return parts.join(',');
}

/** 解析保存串为 Map<id, mask> */
export function parsePermissionString(text?: string | null): Map<number, number> {
  const map = new Map<number, number>();
  for (const part of (text ?? '').split(',')) {
    const [idText, maskText] = part.split('#');
    const id = Number(idText);
    const mask = Number(maskText);
    if (Number.isFinite(id) && id > 0 && Number.isFinite(mask)) map.set(id, mask);
  }
  return map;
}

/** 统计各权限位授权数（用于页头摘要） */
export function summarizePermissions(nodes: PermissionEditNode[]): { flag: number; name: string; count: number }[] {
  return PERMISSION_FLAGS.map((flag) => ({
    flag: flag.value,
    name: flag.name,
    count: nodes.filter((node) => (node.mask & flag.value) !== 0).length,
  }));
}
