/**
 * 下载响应头文件名解析。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fileNameFromDisposition } from '../src/app/utils/download.ts';

describe('Content-Disposition 文件名', () => {
  it('读取 filename* 并解码', () => {
    assert.equal(
      fileNameFromDisposition("attachment; filename*=UTF-8''admin-personal-data-20261221.json"),
      'admin-personal-data-20261221.json',
    );
  });

  it('读取带引号的普通 filename', () => {
    assert.equal(fileNameFromDisposition('attachment; filename="personal-data.json"'), 'personal-data.json');
  });

  it('缺失或非法时安全返回空串', () => {
    assert.equal(fileNameFromDisposition(undefined), '');
    assert.equal(fileNameFromDisposition('attachment'), '');
  });
});
