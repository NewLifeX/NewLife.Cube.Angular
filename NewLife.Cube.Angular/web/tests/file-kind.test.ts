/**
 * 文件管理：压缩/解压可用性与类型筛选。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canCompressFile,
  canDecompressFile,
  countFileKinds,
  fileKindIcon,
  fileKindOf,
} from '../src/app/utils/file-kind.ts';

const f = (name: string, directory = false) => ({ name, directory });

describe('文件压缩与解压', () => {
  it('普通文件可压缩，目录与已压缩包/数据库文件不可压缩', () => {
    assert.equal(canCompressFile(f('readme.txt')), true);
    assert.equal(canCompressFile(f('sub', true)), false);
    assert.equal(canCompressFile(f('..', true)), false);
    assert.equal(canCompressFile(f('archive.zip')), false);
    assert.equal(canCompressFile(f('app.db')), false);
    assert.equal(canCompressFile(f('old.bak')), false);
  });

  it('只有目录之外的压缩包可解压，含 tgz/bz2/xz', () => {
    for (const name of ['a.zip', 'a.rar', 'a.7z', 'a.tar', 'a.gz', 'a.tgz', 'a.bz2', 'a.xz']) {
      assert.equal(canDecompressFile(f(name)), true, name);
    }
    assert.equal(canDecompressFile(f('a.txt')), false);
    assert.equal(canDecompressFile(f('a.zip', true)), false);
  });
});

describe('文件类型', () => {
  it('图片/压缩包/文档/媒体/代码/其它归类与图标', () => {
    assert.equal(fileKindOf(f('a.PNG')), 'image');
    assert.equal(fileKindOf(f('a.tgz')), 'archive');
    assert.equal(fileKindOf(f('a.xlsx')), 'document');
    assert.equal(fileKindOf(f('a.mp4')), 'media');
    assert.equal(fileKindOf(f('a.cs')), 'code');
    assert.equal(fileKindOf(f('a.bin')), 'other');
    assert.equal(fileKindOf(f('folder', true)), 'directory');
    assert.equal(fileKindIcon('archive'), 'container');
    assert.equal(fileKindIcon('image'), 'picture');
    assert.equal(fileKindIcon('directory'), 'folder');
  });

  it('类型计数只统计文件并按固定顺序', () => {
    const items = [
      f('sub', true),
      f('a.png'),
      f('b.jpg'),
      f('c.txt'),
      f('d.zip'),
      f('e.bin'),
    ];
    assert.deepEqual(countFileKinds(items), [
      { kind: 'image', count: 2 },
      { kind: 'archive', count: 1 },
      { kind: 'document', count: 1 },
      { kind: 'other', count: 1 },
    ]);
  });
});
