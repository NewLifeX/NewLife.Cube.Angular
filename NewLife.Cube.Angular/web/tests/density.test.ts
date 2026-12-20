/**
 * 列表显示密度解析：非法值回退 medium。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseDensity } from '../src/app/utils/density.ts';

describe('显示密度', () => {
  it('识别三档合法值', () => {
    assert.equal(parseDensity('compact'), 'compact');
    assert.equal(parseDensity('medium'), 'medium');
    assert.equal(parseDensity('comfortable'), 'comfortable');
  });

  it('空值与非法值回退适中', () => {
    assert.equal(parseDensity(null), 'medium');
    assert.equal(parseDensity('dense'), 'medium');
    assert.equal(parseDensity(1), 'medium');
  });
});
