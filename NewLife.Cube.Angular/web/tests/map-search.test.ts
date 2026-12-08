/**
 * 关联字段模糊搜索的纯逻辑单元测试（SPA-20r）。
 *
 * 覆盖：外键搜索项不得退化成数字区间、无数据源数值列不渲染、关联键归一与选项回显。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DataField } from '@newlifex/cube';
import {
  hasDataSource,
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

  it('无数据源、无映射的纯数值列不渲染搜索项；有数据源的数值列仍渲染', () => {
    assert.equal(isNumericType({ name: 'Count', typeName: 'Int32' }), true);
    assert.equal(resolveSearchControl({ name: 'Count', typeName: 'Int32' }), 'hidden');
    assert.equal(resolveSearchControl({ name: 'Level', typeName: 'Int32', dataSource: { '1': '高' } }), 'select');
    // 文本列保持默认输入
    assert.equal(resolveSearchControl({ name: 'Name', typeName: 'String' }), 'text');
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
    assert.deepEqual(mapSearchRequest({ entity: 'Tenant' }, '  '), { url: '/api/Tenant', params: { pageSize: 20 } });
    assert.deepEqual(mapSearchRequest({ entity: 'Department' }, 'dev'), {
      url: '/api/Department',
      params: { q: 'dev', pageSize: 20 },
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
  it('声明最小与最大值时按区间返回，大小写不敏感', () => {
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', minWidth: 120, columnMaxWidth: 240 }), { min: 120, max: 240 });
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', MinWidth: 100, ColumnMaxWidth: 180 }), { min: 100, max: 180 });
    assert.deepEqual(resolveColumnWidthRange({ name: 'Name', minWidth: 90, columnMaxWidth: 90 } as DataField), {
      min: 90,
      max: 90,
    });
  });

  it('未声明的列返回 undefined（保持原宽度），倒挂区间自动交换', () => {
    assert.equal(columnWidthRangeOf({ name: 'Name' }), undefined);
    assert.equal(columnWidthRangeOf({ name: 'Name', minWidth: 0, columnMaxWidth: '' }), undefined);
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', minWidth: 260, columnMaxWidth: 120 }), { min: 120, max: 260 });
  });

  it('只声明最大值时以 1 为下限，只声明最小值时等价固定宽度', () => {
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', columnMaxWidth: 200 }), { min: 1, max: 200 });
    assert.deepEqual(columnWidthRangeOf({ name: 'Name', minWidth: 150 }), { min: 150, max: 150 });
  });
});
