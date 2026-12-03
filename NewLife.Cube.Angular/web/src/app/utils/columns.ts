/**
 * 列表列设置纯逻辑。
 *
 * 偏好格式与其它皮肤保持一致：`{ hidden: string[], order: string[] }`，字段名大小写不敏感。
 * Angular 皮肤优先保存到后端（用户级），localStorage 仅作为接口不可用时的回退。
 */

import type { DataField } from '@newlifex/cube';

/** 列偏好 */
export interface ColumnPrefs {
  /** 隐藏的列（字段名） */
  hidden: string[];
  /** 列顺序（字段名） */
  order: string[];
}

/** 空偏好 */
export function emptyColumnPrefs(): ColumnPrefs {
  return { hidden: [], order: [] };
}

/** 归一化任意来源的偏好（服务端 JSON / localStorage） */
export function normalizeColumnPrefs(raw: unknown): ColumnPrefs {
  if (!raw || typeof raw !== 'object') return emptyColumnPrefs();
  const data = raw as { hidden?: unknown; order?: unknown };
  return {
    hidden: Array.isArray(data.hidden) ? data.hidden.map(String) : [],
    order: Array.isArray(data.order) ? data.order.map(String) : [],
  };
}

/**
 * 应用列偏好：先按 order 排序，再按 hidden 设置 visible。
 *
 * 元数据 `visible === false` 的列默认隐藏，用户通过偏好显式加入 order 时视为打开。
 */
export function applyColumnPrefs(fields: DataField[], prefs?: ColumnPrefs | null): DataField[] {
  if (!fields.length) return [];
  const lower = (text: string) => text.toLowerCase();
  const hidden = new Set((prefs?.hidden ?? []).map(lower));
  const orderedNames = (prefs?.order ?? []).map(lower);
  const orderedSet = new Set(orderedNames);

  let result: DataField[] = fields.map((field) => ({
    ...field,
    visible: hidden.has(lower(field.name))
      ? false
      : field.visible === false
        ? orderedSet.has(lower(field.name))
        : true,
  }));

  if (orderedNames.length) {
    const byName = new Map(result.map((field) => [lower(field.name), field]));
    const ordered: DataField[] = [];
    for (const name of orderedNames) {
      const field = byName.get(name);
      if (!field) continue;
      ordered.push(field);
      byName.delete(name);
    }
    for (const field of result) {
      if (byName.has(lower(field.name))) ordered.push(field);
    }
    result = ordered;
  }

  return result;
}

/** 由当前字段与勾选状态构建偏好 */
export function buildColumnPrefs(fields: DataField[], hiddenNames: string[]): ColumnPrefs {
  const hidden = new Set(hiddenNames.map((name) => name.toLowerCase()));
  return {
    hidden: fields.filter((field) => hidden.has(field.name.toLowerCase())).map((field) => field.name),
    order: fields.map((field) => field.name),
  };
}

/** 默认偏好：隐藏元数据声明不可见的列 */
export function defaultColumnPrefs(fields: DataField[]): ColumnPrefs {
  return buildColumnPrefs(
    fields,
    fields.filter((field) => field.visible === false).map((field) => field.name),
  );
}

/** 列表实际展示的字段 */
export function visibleFields(fields: DataField[]): DataField[] {
  return fields.filter((field) => field.visible !== false);
}
