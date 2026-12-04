/**
 * 导入结果归一与失败行 CSV 单元测试（C-07 逐行明细）。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeImportResult, toImportErrorCsv } from '../src/app/utils/import-result.ts';

describe('导入结果归一', () => {
  it('解析后端逐行明细（row/sheet）', () => {
    const result = normalizeImportResult({
      code: 0,
      message: 'Imported [x.xlsx], 12 rows.',
      data: {
        total: 12,
        success: 10,
        invalid: 1,
        failed: 1,
        errors: [{ row: 7, message: 'bad format', sheet: 'User' }],
      },
    });

    assert.equal(result.total, 12);
    assert.equal(result.success, 10);
    assert.equal(result.invalid, 1);
    assert.equal(result.failed, 1);
    assert.equal(result.failedAll, false);
    assert.deepEqual(result.errors, [{ line: 7, message: 'bad format', sheet: 'User' }]);
  });

  it('兼容旧版仅消息与字符串明细', () => {
    const legacy = normalizeImportResult({ code: 0, message: '成功 8 行，失败 2 行' });
    assert.equal(legacy.success, 8);
    assert.equal(legacy.failed, 2);
    assert.equal(legacy.total, 10);

    const strings = normalizeImportResult({ code: 0, data: { errors: ['第 3 行：名称不能为空'] } });
    assert.equal(strings.errors[0].line, 3);
  });

  it('批次级失败（row=0）标记整体失败', () => {
    const result = normalizeImportResult({ code: -2, message: 'Import failed.', data: { total: 5, failed: 1, errors: [{ row: 0, message: 'db offline' }] } });
    assert.equal(result.failedAll, true);
    assert.equal(result.errors[0].line, 0);
  });
});

describe('失败行 CSV', () => {
  it('列头固定为 行号,来源,原因 并正确转义', () => {
    const csv = toImportErrorCsv([
      { line: 7, message: 'Input "x", expected number', sheet: 'User' },
      { line: 0, message: 'batch\nfailed' },
    ]);
    const lines = csv.split('\r\n');
    assert.equal(lines[0], '行号,来源,原因');
    assert.equal(lines[1], '7,User,"Input ""x"", expected number"');
    assert.equal(lines[2], ',,"batch\nfailed"');
  });
});
