/**
 * 关联字段模糊搜索的纯逻辑单元测试（SPA-20r）。
 *
 * 覆盖：外键搜索项不得退化成数字区间、无数据源数值列不渲染、关联键归一与选项回显。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DataField } from '@newlifex/cube';
import { resolveColumnWidth } from '@newlifex/cube';
import {
  hasDataSource,
  isMappedField,
  isNumericType,
  mapProviderField,
  normalizeSearchValue,
  resolveColumnWidthRange,
  resolveSearchControl,
} from '../src/app/utils/search.ts';
import { columnWidthRangeOf, mapProviderOf } from '../src/app/utils/meta-extras.ts';
import {
  isUserProvider,
  mapSearchRequest,
  mergeSelectedMapOption,
  toMapOption,
  toMapOptions,
} from '../src/app/utils/map-search.ts';

/** 大基数外键（后端只给 mapProvider，不给 dataSource） */
const tenantField = {
  name: 'TenantId',
  displayName: '租户',
  typeName: 'Int32',
  mapField: 'TenantId',
  mapProvider: { entity: 'Tenant', key: 'Id', display: 'Name', table: 'Tenant' },
} as unknown as DataField;

describe('搜索控件解析（SPA-20r）', () => {
  /**
   * 真实 `/meta` 字段形状（2026-12-08 实测 GET /api/Admin/UserOnline/meta）：
   * mapField 与 mapProvider 同级，typeName 就是 Int32；关联表不大时另带 dataSource。
   */
  const realTenantField = {
    name: 'TenantId',
    displayName: '租户',
    description: '租户',
    typeName: 'Int32',
    mapField: 'TenantId',
    mapProvider: { entity: 'Tenant', key: 'Id', display: 'Name', table: 'Tenant' },
    dataSource: { '1': '默认租户' },
  } as unknown as DataField;

  it('真实 /meta 形状（mapField + mapProvider 同级 + Int32）不会退化成数字区间', () => {
    assert.equal(isMappedField(realTenantField), true);
    // 有关联表数据源 → 下拉
    assert.equal(resolveSearchControl(realTenantField), 'select');
    // 大基数关联（后端不下发 dataSource）→ 远程模糊搜索
    const { dataSource: _omit, ...big } = realTenantField as unknown as Record<string, unknown>;
    assert.equal(resolveSearchControl(big as unknown as DataField), 'map');
  });

  it('旧版后端只有 mapField（无 mapProvider）也不会落入区间', () => {
    const legacy = { name: 'RoleId', typeName: 'Int32', mapField: 'RoleId', mapTypeName: 'Int32' } as DataField;
    assert.equal(isMappedField(legacy), true);
    assert.equal(resolveSearchControl(legacy), 'map');
    assert.equal(mapProviderOf(legacy as unknown as Record<string, unknown>)?.entity, 'Role');
  });

  it('有 mapProvider 无 dataSource 的大基数外键走远程模糊搜索，而不是数字区间', () => {
    assert.equal(resolveSearchControl(tenantField), 'map');
    assert.equal(resolveSearchControl({ ...tenantField, ...{ kind: 'range', end: 'TenantIdTo' } } as DataField), 'map');
  });

  it('关联表不大时后端下发 dataSource，渲染下拉并提交关联键', () => {
    const field = {
      ...tenantField,
      dataSource: { '1': '总部', '2': '分部' },
    } as DataField;
    assert.equal(hasDataSource(field), true);
    assert.equal(resolveSearchControl(field), 'select');
  });

  it('纯数值列无映射 → hidden；有数据源的数值列仍渲染', () => {
    assert.equal(isNumericType({ name: 'Count', typeName: 'Int32' }), true);
    assert.equal(resolveSearchControl({ name: 'Count', typeName: 'Int32' }), 'hidden');
    assert.equal(resolveSearchControl({ name: 'Level', typeName: 'Int32', dataSource: { '1': '高' } }), 'select');
    // 文本列保持默认输入
    assert.equal(resolveSearchControl({ name: 'Name', typeName: 'String' }), 'text');
  });

  it('LOV 值集走异步下拉，地区字段保留级联控件而不是被数值类型隐藏', () => {
    assert.equal(
      resolveSearchControl({ name: 'RoleType', typeName: 'Int32', lovCode: 'Enum.XCode.Membership.RoleTypes' }),
      'lov',
    );
    assert.equal(resolveSearchControl({ name: 'AreaId', typeName: 'Int32', itemType: 'area3' }), 'area');
  });

  it('PascalCase 元数据同样能识别映射', () => {
    const pascal = { name: 'UserId', typeName: 'Int32', MapField: 'UserId', MapProvider: { Entity: 'User', Key: 'Id', Display: 'Name' } };
    const provider = mapProviderField(pascal as unknown as DataField);
    assert.equal(provider?.entity, 'User');
    assert.equal(resolveSearchControl(pascal as unknown as DataField), 'map');
  });

  it('关联键提交为数字，其它搜索值保持原样', () => {
    assert.equal(normalizeSearchValue(tenantField, '7'), 7);
    assert.equal(normalizeSearchValue(tenantField, ''), '');
    assert.equal(normalizeSearchValue({ name: 'Name', typeName: 'String' } as DataField, '7'), '7');
  });
});

describe('关联选项（SPA-20r）', () => {
  const provider = mapProviderOf(tenantField) ?? {};

  it('用户实体走专用模糊接口，其它实体走标准列表接口并取前 20 条', () => {
    assert.equal(isUserProvider({ entity: 'User' }), true);
    assert.deepEqual(mapSearchRequest({ entity: 'User' }, 'adm'), { url: '/Cube/UserSearch', params: { key: 'adm' } });
    // 未下发 area 时按 Admin 兜底；关键字统一用 key（实测 q=xxx 在多数实体上得 0 行）
    assert.deepEqual(mapSearchRequest({ entity: 'Tenant' }, '  '), {
      url: '/api/Admin/Tenant',
      params: { pageSize: 20 },
    });
    assert.deepEqual(mapSearchRequest({ entity: 'Department' }, 'dev'), {
      url: '/api/Admin/Department',
      params: { key: 'dev', pageSize: 20 },
    });
    // 后端下发的 area 优先
    assert.deepEqual(mapSearchRequest({ entity: 'Area', area: 'Cube' }, 'gd'), {
      url: '/api/Cube/Area',
      params: { key: 'gd', pageSize: 20 },
    });
  });

  it('显示 mapProvider.display 并提交关联键，兼容 PascalCase', () => {
    assert.deepEqual(toMapOption({ Id: 5, Name: '总部' }, provider), { value: 5, label: '总部' });
    assert.deepEqual(toMapOption({ id: 6, name: '分部' }, provider), { value: 6, label: '分部' });
    assert.equal(toMapOption({ Name: '缺少主键' }, provider), null);
  });

  it('响应解包为空时不产生脏选项，最多保留 20 条', () => {
    assert.deepEqual(toMapOptions({ code: 0, data: null }, provider), []);
    const rows = Array.from({ length: 30 }, (_, index) => ({ Id: index + 1, Name: `T${index + 1}` }));
    assert.equal(toMapOptions(rows, provider).length, 20);
  });

  it('保留当前选中项，外部预填无原选项时显示 #编号', () => {
    const options = [{ value: 1, label: 'A' }];
    assert.deepEqual(mergeSelectedMapOption(options, 1), options);
    assert.deepEqual(mergeSelectedMapOption(options, 9), [{ value: 9, label: '#9' }, { value: 1, label: 'A' }]);
    const known = { value: 9, label: '总部' };
    assert.deepEqual(mergeSelectedMapOption(options, 9, [known]), [known, { value: 1, label: 'A' }]);
  });
});

describe('列宽区间（SPA-21s）', () => {
  it('声明最小与最大值时按区间返回', () => {
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', minWidth: 120, maxWidth: 240 }), { min: 120, max: 240 });
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', maxWidth: 180 }), { min: 120, max: 180 });
    assert.deepEqual(resolveColumnWidthRange({ name: 'Name', minWidth: 90, maxWidth: 90 } as DataField), {
      min: 90,
      max: 90,
    });
  });

  it('未声明的列返回 undefined（保持原宽度），倒挂区间自动交换', () => {
    assert.equal(columnWidthRangeOf({ name: 'Name' }), undefined);
    assert.equal(columnWidthRangeOf({ name: 'Name', minWidth: 0, maxWidth: '' }), undefined);
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', minWidth: 260, maxWidth: 120 }), { min: 120, max: 260 });
  });

  it('只声明一端时另一端按默认上下限补齐', () => {
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', maxWidth: 200 }), { min: 120, max: 200 });
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', minWidth: 150 }), { min: 150, max: 420 });
  });

  it('有区间的列不再输出固定 width（由 min/max 撑开），未声明列保持原固定宽度', () => {
    // 模拟动态页列宽逻辑：有区间 → width 必须为 null（否则主键/数值列的固定像素会压死区间）
    const ranged = { name: 'Provider', minWidth: 120, maxWidth: 240 } as DataField;
    assert.ok(resolveColumnWidthRange(ranged));
    assert.equal(styleWidthOf(ranged), null);
    assert.equal(`${resolveColumnWidthRange(ranged)!.min}px`, '120px');
    assert.equal(`${resolveColumnWidthRange(ranged)!.max}px`, '240px');

    const plain = { name: 'Id', typeName: 'Int32', primaryKey: true } as DataField;
    assert.equal(resolveColumnWidthRange(plain), undefined);
    assert.equal(styleWidthOf(plain), '80px');
  });
});

/** 复刻动态页 `columnStyleWidth` 的判定：有区间时不输出固定宽度 */
function styleWidthOf(field: DataField): string | null {
  if (resolveColumnWidthRange(field)) return null;
  const width = resolveColumnWidth(field);
  return width ? `${width}px` : null;
}
