/**
 * 数据库管理数据归一化。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  columnFlag,
  normalizeDbList,
  normalizeDiffList,
  normalizeSchemaList,
  precisionText,
} from '../src/app/utils/db-schema.ts';

describe('数据库管理数据', () => {
  it('解包 ApiResponse 并兼容 PascalCase 字段', () => {
    assert.deepEqual(
      normalizeDbList({
        code: 0,
        data: [{ Name: 'Main', Type: 2, TypeName: 'SQLite', ConnStr: 'Data Source=***', Tables: 3, Entities: 4, Backups: 1 }],
      }),
      [{
        name: 'Main',
        type: '2',
        typeName: 'SQLite',
        version: '',
        driver: '',
        driverVersion: '',
        entities: 4,
        tables: 3,
        backups: 1,
        connStr: 'Data Source=***',
      }],
    );
  });

  it('归一化表/实体结构与列标志', () => {
    const list = normalizeSchemaList({
      data: [{
        tableName: 'User',
        name: '用户',
        count: '2',
        columns: [{ name: 'Id', primaryKey: true, identity: true, nullable: false, length: 4 }],
      }],
    });
    assert.equal(list[0].columns[0].name, 'Id');
    assert.equal(list[0].columns[0].identity, true);
    assert.equal(columnFlag(list[0].columns[0]), 'AI');
    assert.equal(columnFlag({ primaryKey: true, identity: false, unique: false }), 'PK');
    assert.equal(columnFlag({ primaryKey: false, identity: false, unique: true }), 'UQ');
    assert.equal(precisionText({ precision: 10, scale: 2 }), '(10, 2)');
    assert.equal(precisionText({ precision: 0, scale: 0 }), '');
  });

  it('归一化模型差异', () => {
    const list = normalizeDiffList({ data: [{ name: 'User', tableName: 'User', hasEntityModel: true, extraColumns: ['Ex1'], xmlFragment: '<Column />' }] });
    assert.deepEqual(list[0].extraColumns, ['Ex1']);
    assert.equal(list[0].hasEntityModel, true);
  });
});
