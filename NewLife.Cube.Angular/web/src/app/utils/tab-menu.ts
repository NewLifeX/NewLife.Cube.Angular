/**
 * 页签右键菜单的纯逻辑。
 *
 * Vue 皮肤已把目标页签判定和视口收拢逻辑放在共享包；当前锁定的
 * `@newlifex/cube` 尚未包含 `getTabMenuState`，先在皮肤内实现同样的行为，
 * 待共享包发布后可直接替换为共享导出。
 */

import type { TabItem } from '@newlifex/cube';

/** 页签右键菜单动作 */
export type TabMenuAction = 'refresh' | 'close' | 'closeOthers' | 'closeAll';

/** 页签右键菜单各项是否可用 */
export interface TabMenuState {
  refresh: boolean;
  close: boolean;
  closeOthers: boolean;
  closeAll: boolean;
}

/** 菜单在视口内的安全边距 */
export const TAB_MENU_GAP = 8;

/** 视口内的菜单位置 */
export interface TabMenuPoint {
  left: number;
  top: number;
}

/**
 * 计算目标页签的菜单项状态。
 *
 * 首页固定标签不能「关闭当前」，但仍可对其执行「关闭其他」「关闭全部」；
 * 没有可关闭目标时对应项禁用。
 *
 * @param tabs 当前标签列表
 * @param id 右键目标标签 id
 * @returns 菜单各项是否可用；目标不存在时全部不可用
 */
export function getTabMenuState(tabs: readonly TabItem[], id: string): TabMenuState {
  const list = tabs ?? [];
  const target = list.find((item) => item.id === id);
  if (!target) return { refresh: false, close: false, closeOthers: false, closeAll: false };

  return {
    refresh: true,
    close: target.closable,
    closeOthers: list.some((item) => item.closable && item.id !== id),
    closeAll: list.some((item) => item.closable),
  };
}

/**
 * 将菜单位置收拢到视口内，优先保留鼠标所在的位置。
 *
 * @param x 鼠标横坐标
 * @param y 鼠标纵坐标
 * @param menuWidth 菜单实际宽度
 * @param menuHeight 菜单实际高度
 * @param viewportWidth 视口宽度
 * @param viewportHeight 视口高度
 * @param gap 视口安全边距
 * @returns 不超出视口的菜单位置
 */
export function clampTabMenuPosition(
  x: number,
  y: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  gap = TAB_MENU_GAP,
): TabMenuPoint {
  const maxLeft = Math.max(gap, viewportWidth - menuWidth - gap);
  const maxTop = Math.max(gap, viewportHeight - menuHeight - gap);

  return {
    left: Math.min(Math.max(x, gap), maxLeft),
    top: Math.min(Math.max(y, gap), maxTop),
  };
}
