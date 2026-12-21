/**
 * Angular 皮肤默认主题设置单元测试。
 */

import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  THEME_KEY,
  applySiteDefaultTheme,
  fetchSiteDefaultTheme,
  hasThemePreference,
  loadDarkMode,
  normalizeDefaultTheme,
  pickDefaultTheme,
  resolveDefaultTheme,
} from '../src/app/utils/theme.ts';

interface WindowOptions {
  stored?: string;
  systemDark?: boolean;
  blocked?: boolean;
}

function installWindow(options: WindowOptions = {}) {
  const store = new Map<string, string>();
  if (options.stored !== undefined) store.set(THEME_KEY, options.stored);
  const blocked = options.blocked === true;
  const localStorage = {
    getItem(key: string) {
      if (blocked) throw new Error('storage blocked');
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (blocked) throw new Error('storage blocked');
      store.set(key, value);
    },
    removeItem(key: string) {
      if (blocked) throw new Error('storage blocked');
      store.delete(key);
    },
  };
  const queries: string[] = [];
  const win = {
    localStorage,
    matchMedia(query: string) {
      queries.push(query);
      return { matches: options.systemDark === true };
    },
  };
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });
  return { store, queries };
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'window');
});

describe('Angular 皮肤默认主题设置', () => {
  it('归一后端主题值，忽略大小写空白与非法值', () => {
    assert.equal(normalizeDefaultTheme('system'), 'system');
    assert.equal(normalizeDefaultTheme(' DARK '), 'dark');
    assert.equal(normalizeDefaultTheme('Light'), 'light');
    assert.equal(normalizeDefaultTheme('auto'), null);
    assert.equal(normalizeDefaultTheme('unknown'), null);
    assert.equal(normalizeDefaultTheme(undefined), null);
  });

  it('解析接口响应，兼容 ApiResponse 信封、直接对象与 PascalCase', () => {
    assert.equal(pickDefaultTheme({ code: 0, data: { defaultTheme: 'dark' } }), 'dark');
    assert.equal(pickDefaultTheme({ DefaultTheme: 'light' }), 'light');
    assert.equal(pickDefaultTheme({ code: 0, data: null }), undefined);
    assert.equal(pickDefaultTheme(null), undefined);
  });

  it('system 按浏览器系统偏好解析，显式明暗值优先', () => {
    assert.equal(resolveDefaultTheme('system', true), true);
    assert.equal(resolveDefaultTheme('system', false), false);
    assert.equal(resolveDefaultTheme('dark', false), true);
    assert.equal(resolveDefaultTheme('light', true), false);
    assert.equal(resolveDefaultTheme('unknown', true), null);
  });

  it('无本地偏好时跟随系统，有本地选择时以本地偏好为准', () => {
    const first = installWindow({ systemDark: true });
    assert.equal(hasThemePreference(), false);
    assert.equal(loadDarkMode(), true);
    assert.deepEqual(first.queries, ['(prefers-color-scheme: dark)']);

    const second = installWindow({ stored: 'light', systemDark: true });
    assert.equal(hasThemePreference(), true);
    assert.equal(loadDarkMode(), false);
    assert.deepEqual(second.queries, []);
  });

  it('读取站点默认主题：未选择过主题时应用且不写入本地偏好', async () => {
    const { store } = installWindow({ systemDark: true });
    const applied: boolean[] = [];
    await fetchSiteDefaultTheme(
      async () => ({ data: { code: 0, data: { defaultTheme: 'dark' } } }),
      dark => applied.push(dark),
    );
    assert.deepEqual(applied, [true]);
    assert.equal(store.get(THEME_KEY), undefined);

    await fetchSiteDefaultTheme(
      async () => ({ data: { code: 0, data: { defaultTheme: 'system' } } }),
      dark => applied.push(dark),
    );
    assert.deepEqual(applied, [true, true]);
    assert.equal(store.get(THEME_KEY), undefined);
  });

  it('用户已手动选择主题时不被站点默认值覆盖', async () => {
    const { store } = installWindow({ stored: 'light', systemDark: true });
    let applied = false;
    await fetchSiteDefaultTheme(
      async () => ({ data: { code: 0, data: { defaultTheme: 'dark' } } }),
      () => {
        applied = true;
      },
    );
    assert.equal(applied, false);
    assert.equal(store.get(THEME_KEY), 'light');
  });

  it('非法默认值不应用，读取失败静默回退', async () => {
    installWindow({ systemDark: true });
    let applied = false;
    const apply = () => {
      applied = true;
    };
    assert.equal(applySiteDefaultTheme('unknown', apply), false);
    await assert.doesNotReject(() =>
      fetchSiteDefaultTheme(async () => {
        throw new Error('network');
      }, apply),
    );
    assert.equal(applied, false);
  });

  it('本地存储不可用时安全回退，不抛出异常', () => {
    installWindow({ blocked: true, systemDark: false });
    assert.equal(hasThemePreference(), false);
    assert.equal(loadDarkMode(), false);
    let applied = false;
    assert.equal(
      applySiteDefaultTheme('dark', () => {
        applied = true;
      }),
      true,
    );
    assert.equal(applied, true);
  });
});
