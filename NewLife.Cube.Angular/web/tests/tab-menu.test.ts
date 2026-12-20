/**
 * 页签右键菜单：目标页签状态与视口位置。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createTab, type TabItem } from '@newlifex/cube';
import { clampTabMenuPosition, getTabMenuState } from '../src/app/utils/tab-menu.ts';

const home = createTab('/home', '/home', '首页');
const user = createTab('/Admin/User', '/Admin/User', '用户');
const role = createTab('/Admin/Role', '/Admin/Role', '角色');

function tabs(...items: TabItem[]): TabItem[] {
  return [home, ...items];
}

describe('页签右键菜单状态', () => {
  it('固定首页只禁止关闭当前，其他关闭项按可关闭目标判断', () => {
    assert.deepEqual(getTabMenuState(tabs(user, role), home.id), {
      refresh: true,
      close: false,
      closeOthers: true,
      closeAll: true,
    });
  });

  it('普通页签无其他可关闭标签时关闭其他禁用', () => {
    assert.deepEqual(getTabMenuState(tabs(user), user.id), {
      refresh: true,
      close: true,
      closeOthers: false,
      closeAll: true,
    });
  });

  it('只有固定首页时关闭全部禁用', () => {
    assert.deepEqual(getTabMenuState([home], home.id), {
      refresh: true,
      close: false,
      closeOthers: false,
      closeAll: false,
    });
  });

  it('目标不存在时全部禁用', () => {
    assert.deepEqual(getTabMenuState(tabs(user), '/missing'), {
      refresh: false,
      close: false,
      closeOthers: false,
      closeAll: false,
    });
  });
});

describe('页签右键菜单位置', () => {
  it('视口内保持鼠标坐标', () => {
    assert.deepEqual(clampTabMenuPosition(100, 120, 160, 160, 1440, 900), { left: 100, top: 120 });
  });

  it('右边缘与下边缘向内收拢', () => {
    assert.deepEqual(clampTabMenuPosition(1400, 880, 160, 160, 1440, 900), { left: 1272, top: 732 });
  });

  it('小于安全边距时贴住安全边距', () => {
    assert.deepEqual(clampTabMenuPosition(-10, 2, 160, 160, 1440, 900), { left: 8, top: 8 });
  });

  it('视口比菜单还小时仍返回安全边距', () => {
    assert.deepEqual(clampTabMenuPosition(50, 50, 160, 160, 120, 120), { left: 8, top: 8 });
  });
});
