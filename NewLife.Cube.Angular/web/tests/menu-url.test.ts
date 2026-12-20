/**
 * 菜单地址归一：兼容历史根路径前缀并保留查询串/外链。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isExternalMenuUrl, normalizeLegacyMenuUrl } from '../src/app/utils/menu-url.ts';

describe('菜单地址归一', () => {
  it('剥掉 ~/ 与 /~/ 前缀', () => {
    assert.equal(normalizeLegacyMenuUrl('~/Admin/User'), '/Admin/User');
    assert.equal(normalizeLegacyMenuUrl('/~/Admin/User'), '/Admin/User');
  });

  it('保留查询串和片段，不误改普通站内路径', () => {
    assert.equal(normalizeLegacyMenuUrl('~/Admin/User?q=a#top'), '/Admin/User?q=a#top');
    assert.equal(normalizeLegacyMenuUrl('/Admin/User'), '/Admin/User');
  });

  it('外链、协议地址和片段原样保留', () => {
    assert.equal(normalizeLegacyMenuUrl('https://example.test/a?q=1'), 'https://example.test/a?q=1');
    assert.equal(normalizeLegacyMenuUrl('mailto:a@example.test'), 'mailto:a@example.test');
    assert.equal(normalizeLegacyMenuUrl('#section'), '#section');
    assert.equal(isExternalMenuUrl('//cdn.example.test/a'), true);
  });
});
