/**
 * 图表离线地图与权限整菜单快捷操作的单元测试（SPA-30r / SPA-49r）。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CHINA_MAP_NAME,
  containsMapChart,
  hasMapSeries,
  normalizeMapOption,
  toChartOptions,
  toProvinceShortName,
  withChinaGeo,
} from '../src/app/utils/chart-map.ts';
import { applyPermissionBatch, batchMask, canGrantReadOnly } from '../src/app/utils/permission-batch.ts';
import { buildPermissionTree, type PermissionEditNode } from '../src/app/utils/permission-tree.ts';

/** 构造权限节点 */
function node(id: number, granted: number, flags = [0x01, 0x02, 0x04, 0x08], children: PermissionEditNode[] = []): PermissionEditNode {
  return {
    id,
    name: `M${id}`,
    displayName: `菜单${id}`,
    flags: flags.map((value) => ({ value, name: `F${value}` })),
    granted,
    mask: granted,
    parentId: 0,
    depth: 0,
    children,
  };
}

describe('图表入口与离线地图（SPA-30r）', () => {
  it('图表接口响应只接受数组，空数据不出现入口', () => {
    assert.deepEqual(toChartOptions(null), []);
    assert.deepEqual(toChartOptions({ code: 0, data: [] }), []);
    assert.equal(toChartOptions([{ title: 'A' }]).length, 1);
  });

  it('识别地图图表并给地图补 geo 组件，非地图图表原样返回', () => {
    const map = { series: [{ type: 'map', data: [{ name: '北京市', value: 3 }] }, { type: 'scatter', data: [] }] };
    assert.equal(hasMapSeries(map), true);
    assert.equal(hasMapSeries({ series: [{ type: 'bar' }] }), false);
    assert.equal(containsMapChart([{ series: [{ type: 'bar' }] }, map]), true);

    const geo = withChinaGeo(map) as { geo?: { map: string } };
    assert.equal(geo.geo?.map, CHINA_MAP_NAME);
    assert.equal(withChinaGeo({ series: [{ type: 'bar' }] })['geo'], undefined);
  });

  it('地图数据省份名归一到 GeoJSON 简称', () => {
    assert.equal(toProvinceShortName('北京市'), '北京');
    assert.equal(toProvinceShortName('内蒙古自治区'), '内蒙古');
    assert.equal(toProvinceShortName('广西壮族自治区'), '广西');
    assert.equal(toProvinceShortName('北京'), '北京');
    assert.equal(toProvinceShortName(''), '');

    const normalized = normalizeMapOption(mapOption()) as { series: Array<{ data: Array<{ name: string }> }> };
    assert.equal(normalized.series[0].data[0].name, '北京');
    // 非地图系列不受影响
    assert.deepEqual(normalized.series[1].data, [{ value: [116.4, 39.9] }]);
  });
});

/** 待归一的地图 option */
function mapOption() {
  return {
    series: [
      { type: 'map', data: [{ name: '北京市', value: 3 }] },
      { type: 'scatter', coordinateSystem: 'geo', data: [{ value: [116.4, 39.9] }] },
    ],
  };
}

describe('权限整菜单快捷操作（SPA-49r）', () => {
  const tree = buildPermissionTree([
    { id: 1, name: 'Admin', displayName: '系统', flags: [], granted: 1, children: [
      { id: 2, name: 'User', displayName: '用户', flags: [], granted: 3, children: [] },
    ] },
  ]);

  it('全部权限勾满可授权位，只读只保留查看位，清空全部取消', () => {
    const all = applyPermissionBatch(tree, 'all');
    // 未声明 flags 的节点按内建 6 位权限（权限树归一化时补齐）整体授权
    assert.deepEqual(all.map((item) => item.mask), [0x3f]);
    assert.deepEqual(all[0].children.map((item) => item.mask), [0x3f]);

    const read = applyPermissionBatch(tree, 'read');
    assert.deepEqual(read.map((item) => item.mask), [0x01]);

    const none = applyPermissionBatch(tree, 'none');
    assert.deepEqual(none.map((item) => item.mask), [0]);
    assert.deepEqual(none[0].children.map((item) => item.mask), [0]);
  });

  it('受限模式只改动自己拥有的位，系统管理员授予的其它位保持不变', () => {
    const restrictedNode = node(5, 0x03);
    assert.equal(batchMask(restrictedNode, 'all', true), 0x03);
    assert.equal(batchMask(restrictedNode, 'none', true), 0x03);
    // 非受限模式可以整体放权或清空
    assert.equal(batchMask(restrictedNode, 'all', false), 0x0f);
    assert.equal(batchMask(restrictedNode, 'none', false), 0);
  });

  it('不可修改原树，且只在存在查看位时可用「只读权限」', () => {
    const before = JSON.stringify(tree);
    applyPermissionBatch(tree, 'all');
    assert.equal(JSON.stringify(tree), before);
    assert.equal(canGrantReadOnly(tree), true);
    assert.equal(canGrantReadOnly([node(9, 0, [0x02, 0x04])]), false);
  });
});
