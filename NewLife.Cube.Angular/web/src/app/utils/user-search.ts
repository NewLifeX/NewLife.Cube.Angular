/**
 * 用户远程模糊搜索的纯逻辑。
 *
 * 日志等大基数关联字段（后端 `itemType=user`）不预加载全量用户，
 * 只保留 `/Cube/UserSearch` 返回的前 20 条建议，提交用户编号。
 */

/** 用户搜索建议项（兼容后端 camelCase / PascalCase） */
export interface UserSearchItem {
  id?: number | string;
  Id?: number | string;
  code?: string;
  Code?: string;
  name?: string;
  Name?: string;
  displayName?: string;
  DisplayName?: string;
}

/** 下拉选项 */
export interface UserOption {
  value: number;
  label: string;
}

/** 用户编号归一：仅接受正整数 */
export function normalizeUserId(value: unknown): number | undefined {
  const id = Number(value);
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

/** 用户行 → 下拉选项；名称优先 displayName，附带代码便于区分同名 */
export function toUserOption(row: UserSearchItem): UserOption | null {
  const id = normalizeUserId(row.id ?? row.Id);
  if (!id) return null;
  const name = String(row.displayName ?? row.DisplayName ?? row.name ?? row.Name ?? row.code ?? row.Code ?? '');
  const code = String(row.code ?? row.Code ?? '');
  const label = name && code && name !== code ? `${name}（${code}）` : name || code || `#${id}`;
  return { value: id, label };
}

/** 统一响应信封：兼容 `{ data: [...] }` 与直接数组 */
export function unwrapUserSearchItems(body: unknown): UserSearchItem[] {
  if (Array.isArray(body)) return body as UserSearchItem[];
  const data = (body as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(data) ? (data as UserSearchItem[]) : [];
}

/**
 * 保留当前选中用户：搜索结果不含该用户时补回原选项；
 * 外部（如 URL userId）预填时没有原选项，则显示 `#编号` 占位。
 */
export function mergeSelectedUserOption(
  options: UserOption[],
  selectedId?: number,
  previous?: UserOption[],
): UserOption[] {
  if (!selectedId || options.some((item) => item.value === selectedId)) return options;
  const known = previous?.find((item) => item.value === selectedId);
  return [known ?? { value: selectedId, label: `#${selectedId}` }, ...options];
}
