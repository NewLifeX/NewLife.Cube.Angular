/**
 * AI 助手纯逻辑单元测试：SSE 解析、会话号、查询编码、填表合并与 Markdown 渲染。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  encodeAiQuery,
  loadAiSessionId,
  mergeAiFillValues,
  parseAiTarget,
  parseSseChunk,
  resetAiSessionId,
  resolveFillKey,
  serializeAiResult,
} from '../src/app/utils/ai.ts';
import { escapeHtml, renderMarkdown } from '../src/app/utils/markdown.ts';
import { sanitizeHtml } from '../src/app/utils/sanitize.ts';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

describe('AI 目标与会话', () => {
  it('解析区域与控制器', () => {
    assert.deepEqual(parseAiTarget('/School/Student?x=1'), { area: 'School', controller: 'Student' });
    assert.deepEqual(parseAiTarget('/home'), { area: '', controller: 'home' });
  });

  it('会话号按页面隔离并可重置', () => {
    const storage = memoryStorage();
    const first = loadAiSessionId('/School/Student', storage);
    assert.ok(first.startsWith('s'));
    assert.equal(loadAiSessionId('/School/Student', storage), first);
    const reset = resetAiSessionId('/School/Student', storage);
    assert.notEqual(reset, first);
    assert.notEqual(loadAiSessionId('/Admin/User', storage), reset);
  });
});

describe('SSE 解析', () => {
  it('跨块拼接并按 data: 解析事件', () => {
    const first = parseSseChunk('', 'data: {"type":"content_delta","content":"你"}\n');
    assert.equal(first.events.length, 1);
    assert.equal(first.events[0].content, '你');

    const second = parseSseChunk('data: {"type":"content_delta",', ' "content":"好"}\n');
    assert.equal(second.events.length, 1);
    assert.equal(second.events[0].content, '好');
  });

  it('忽略非法 JSON 行', () => {
    const result = parseSseChunk('', 'data: not-json\n\n');
    assert.equal(result.events.length, 0);
  });

  it('查询条件编码为空时不产生内容', () => {
    assert.equal(encodeAiQuery({ q: '', page: undefined }), '');
    const encoded = encodeAiQuery({ q: '学生', page: 1 });
    const decoded = Buffer.from(encoded, 'base64').toString('utf8');
    assert.equal(decoded, 'q=%E5%AD%A6%E7%94%9F&page=1');
  });
});

describe('run_js 结果序列化', () => {
  it('处理循环引用与函数', () => {
    const obj: Record<string, unknown> = { a: 1 };
    obj['self'] = obj;
    assert.equal(serializeAiResult(obj), '[object Object]');
    assert.equal(serializeAiResult(() => 1), '[Function]');
    assert.equal(serializeAiResult(undefined), 'undefined');
  });
});

describe('AI 填表合并', () => {
  it('优先复用已有大小写不敏感键', () => {
    const model: Record<string, unknown> = { shortText: '' };
    assert.equal(resolveFillKey(model, 'ShortText'), 'shortText');
    assert.equal(resolveFillKey(model, 'NewField'), 'newField');
    const count = mergeAiFillValues(model, { ShortText: 'hello', NewField: 1 });
    assert.equal(count, 2);
    assert.equal(model['shortText'], 'hello');
    assert.equal(model['newField'], 1);
  });
});

describe('Markdown 渲染', () => {
  it('转义 raw HTML 与脚本', () => {
    const html = renderMarkdown('<script>alert(1)</script>');
    assert.ok(!html.includes('<script>'));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.equal(escapeHtml('<b>&"'), '&lt;b&gt;&amp;&quot;');
  });

  it('渲染标题/列表/代码块/表格', () => {
    const html = renderMarkdown('# 标题\n\n- a\n- b\n\n```ts\nconst a = 1;\n```\n\n| A | B |\n| --- | --- |\n| 1 | 2 |');
    assert.ok(html.includes('<h1>标题</h1>'));
    assert.ok(html.includes('<ul><li>a</li><li>b</li></ul>'));
    assert.ok(html.includes('<code class="language-ts">const a = 1;</code>'));
    assert.ok(html.includes('<table>'));
  });

  it('危险链接协议被过滤', () => {
    const html = renderMarkdown('[x](javascript:alert(1))');
    assert.ok(!html.includes('javascript:'));
  });

  it('粗体/斜体/行内代码', () => {
    const html = renderMarkdown('**粗** *斜* `code`');
    assert.ok(html.includes('<strong>粗</strong>'));
    assert.ok(html.includes('<em>斜</em>'));
    assert.ok(html.includes('<code>code</code>'));
  });

  it('mermaid 代码块经白名单清理后仍保留 language-mermaid 类名', () => {
    const html = sanitizeHtml(renderMarkdown('```mermaid\ngraph TD\n  A --> B\n```'));
    assert.ok(html.includes('class="language-mermaid"'));
    assert.ok(html.includes('graph TD'));
  });
});
