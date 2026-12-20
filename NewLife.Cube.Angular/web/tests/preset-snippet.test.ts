/**
 * 页面扩展骨架生成。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPagePresetSnippet } from '../src/app/utils/preset-snippet.ts';

describe('页面扩展骨架', () => {
  it('包含列表、表单、搜索与工具栏入口', () => {
    const text = buildPagePresetSnippet('/Admin/User');
    assert.match(text, /registerPagePreset\('\/Admin\/User', \{/);
    assert.match(text, /list: \{ order: \[\] \}/);
    assert.match(text, /form: \{ columns: 2 \}/);
    assert.match(text, /search: \{ remove: \[\] \}/);
    assert.match(text, /toolbar: \{ remove: \[\] \}/);
  });

  it('空路径回退根路径并过滤单引号', () => {
    assert.match(buildPagePresetSnippet(''), /registerPagePreset\('\/'/);
    assert.equal(buildPagePresetSnippet("/Admin/O'Reilly").includes("O'Reilly"), false);
  });
});
