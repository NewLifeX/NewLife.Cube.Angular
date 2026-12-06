/**
 * JSON 文本工具单元测试（格式化/压缩/校验）。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compactJsonText, formatJsonText, isValidJsonText, jsonPreview, parseJsonText } from '../src/app/utils/json.ts';

describe('JSON 文本工具', () => {
  it('解析合法、空值与非法文本', () => {
    assert.deepEqual(parseJsonText('{"a":1}'), { ok: true, value: { a: 1 } });
    assert.deepEqual(parseJsonText(''), { ok: true, value: undefined });
    assert.equal(parseJsonText('{bad').ok, false);
    assert.equal(isValidJsonText('{"a":1}'), true);
  });

  it('格式化与压缩', () => {
    assert.equal(formatJsonText('{"a":1}'), '{\n  "a": 1\n}');
    assert.equal(compactJsonText('{\n  "a": 1\n}'), '{"a":1}');
  });

  it('非法文本原样保留', () => {
    const text = '{"a":}';
    assert.equal(formatJsonText(text), text);
    assert.equal(compactJsonText(text), text);
  });

  it('列表摘要压缩并截断', () => {
    assert.equal(jsonPreview('{\n  "a": 1\n}', 5), '{"a":…');
  });
});
