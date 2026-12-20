/**
 * 访问令牌自动续期：登录授予资格、轮换与迟到响应保护。
 */

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  clearRefreshToken,
  createTokenRefreshPolicy,
  getRefreshGeneration,
  getRefreshToken,
  getRememberLogin,
  isRefreshSessionEligible,
  revokeRefreshSession,
  storeLoginRefreshToken,
  type TokenRefreshTransport,
} from '../src/app/utils/token-refresh.ts';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  clear(): void {
    this.data.clear();
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  get length(): number {
    return this.data.size;
  }
}

const memory = new MemoryStorage();

beforeEach(() => {
  memory.clear();
  revokeRefreshSession();
  clearRefreshToken();
  (globalThis as unknown as { window: unknown }).window = { localStorage: memory };
});

afterEach(() => {
  delete (globalThis as unknown as { window?: unknown }).window;
});

function transport(overrides: Partial<TokenRefreshTransport> = {}): TokenRefreshTransport {
  let token = 'old-access';
  return {
    getAccessToken: () => token,
    setAccessToken: (next) => {
      token = next;
    },
    requestRefresh: async () => ({ accessToken: 'new-access', refreshToken: 'new-refresh', expireIn: 3600 }),
    ...overrides,
  };
}

describe('登录授予刷新资格', () => {
  it('记住我且拿到刷新令牌后启用策略', () => {
    storeLoginRefreshToken('refresh-1', true, 'admin');
    assert.equal(getRememberLogin(), true);
    assert.equal(getRefreshToken(), 'refresh-1');
    assert.equal(isRefreshSessionEligible(), true);
    assert.equal(createTokenRefreshPolicy(transport()).isEnabled(), true);
  });

  it('未记住、缺刷新令牌或缺用户名时撤销旧资格', () => {
    storeLoginRefreshToken('refresh-1', true, 'admin');
    storeLoginRefreshToken('refresh-2', false, 'admin');
    assert.equal(isRefreshSessionEligible(), false);
    assert.equal(getRefreshToken(), '');
    assert.equal(createTokenRefreshPolicy(transport()).isEnabled(), false);

    storeLoginRefreshToken('refresh-1', true, 'admin');
    storeLoginRefreshToken(undefined, true, 'admin');
    assert.equal(isRefreshSessionEligible(), false);
    assert.equal(getRefreshToken(), '');
  });

  it('退出或取消记住会递增代数', () => {
    storeLoginRefreshToken('refresh-1', true, 'admin');
    const first = getRefreshGeneration();
    revokeRefreshSession();
    assert.equal(getRefreshGeneration(), first + 1);
    assert.equal(isRefreshSessionEligible(), false);
  });
});

describe('刷新策略', () => {
  it('刷新成功后写入新访问令牌与轮换刷新令牌', async () => {
    storeLoginRefreshToken('refresh-1', true, 'admin');
    const t = transport();
    let seen = '';
    const policy = createTokenRefreshPolicy({
      ...t,
      requestRefresh: async (refreshToken, userName) => {
        seen = `${userName}:${refreshToken}`;
        return t.requestRefresh(refreshToken, userName);
      },
    });
    await policy.refresh();
    assert.equal(seen, 'admin:refresh-1');
    assert.equal(t.getAccessToken(), 'new-access');
    assert.equal(getRefreshToken(), 'new-refresh');
  });

  it('刷新响应缺少访问令牌时拒绝', async () => {
    storeLoginRefreshToken('refresh-1', true, 'admin');
    const policy = createTokenRefreshPolicy(
      transport({ requestRefresh: async () => ({ accessToken: '' }) }),
    );
    await assert.rejects(() => policy.refresh(), /Invalid refresh response/);
  });

  it('在途刷新遇到退出后不复活旧登录', async () => {
    storeLoginRefreshToken('refresh-1', true, 'admin');
    let release!: (value: { accessToken: string }) => void;
    const t = transport({
      requestRefresh: () => new Promise((resolve) => {
        release = resolve;
      }),
    });
    const policy = createTokenRefreshPolicy(t);
    const pending = policy.refresh();
    revokeRefreshSession();
    release({ accessToken: 'late-access' });
    await assert.rejects(() => pending, /Refresh session changed/);
    assert.equal(t.getAccessToken(), 'old-access');
  });
});
