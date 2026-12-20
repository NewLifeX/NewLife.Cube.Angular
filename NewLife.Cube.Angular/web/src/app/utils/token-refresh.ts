/**
 * 访问令牌自动续期（与最新 Vue 皮肤同口径）。
 *
 * 勾选“记住我”的密码登录、验证码登录与 SSO 回跳具备刷新资格；刷新资格只由
 * 本次成功登录授予，退出、换账号或取消记住后立即撤销。刷新令牌与用户名
 * 保存在 localStorage，访问令牌仍由共享包 TokenManager 管理。
 */

import type { LoginResult, TokenRefreshOptions } from '@newlifex/cube';

const REMEMBER_KEY = 'cube.angular.rememberLogin';
const ELIGIBLE_KEY = 'cube.angular.tokenRefreshEligible';
const USER_KEY = 'cube.angular.refreshUser';
const REFRESH_KEY = 'cube.angular.refreshToken';

let generation = 0;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function read(key: string): string {
  try {
    return storage()?.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function write(key: string, value: string): void {
  try {
    const store = storage();
    if (store) store.setItem(key, value);
  } catch {
    /* 隐私模式忽略 */
  }
}

function remove(key: string): void {
  try {
    storage()?.removeItem(key);
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 读取“记住我”偏好（只保存选择，不代表本次会话具备刷新资格） */
export function getRememberLogin(): boolean {
  return read(REMEMBER_KEY) === 'true';
}

/** 保存“记住我”偏好；取消勾选立即撤销刷新资格 */
export function setRememberLogin(remember: boolean): void {
  write(REMEMBER_KEY, String(remember));
  if (!remember) revokeRefreshSession();
}

/** 撤销刷新资格并让在途刷新响应失效 */
export function revokeRefreshSession(): void {
  generation += 1;
  remove(ELIGIBLE_KEY);
  remove(USER_KEY);
}

/** 记录本次成功登录的刷新资格与用户名 */
export function rememberLoginSession(remember: boolean, userName?: string): void {
  setRememberLogin(remember);
  if (!remember) return;
  write(ELIGIBLE_KEY, 'true');
  if (userName) write(USER_KEY, userName);
}

/** 读取刷新令牌 */
export function getRefreshToken(): string {
  return read(REFRESH_KEY);
}

/** 保存轮换后的刷新令牌或新登录的刷新令牌 */
export function setRefreshToken(token: string): void {
  if (token) write(REFRESH_KEY, token);
  else remove(REFRESH_KEY);
}

/** 清除刷新令牌 */
export function clearRefreshToken(): void {
  remove(REFRESH_KEY);
}

/** 读取刷新令牌归属用户名（后端刷新接口同时核对） */
export function getRefreshUserName(): string {
  return read(USER_KEY);
}

/** 当前会话是否具备刷新资格 */
export function isRefreshSessionEligible(): boolean {
  return getRememberLogin() && read(ELIGIBLE_KEY) === 'true' && !!getRefreshUserName();
}

/** 刷新会话代数：登录/退出时变化，用于丢弃迟到响应 */
export function getRefreshGeneration(): number {
  return generation;
}

/**
 * 把一次成功登录结果写入刷新会话。
 *
 * 没有勾选记住我、没有返回刷新令牌或缺少用户名时，撤销旧资格并清掉
 * 上一账号可能遗留的刷新令牌。
 *
 * @param refreshToken 登录返回的刷新令牌
 * @param remember 本次登录是否允许自动续期
 * @param userName 登录账号
 */
export function storeLoginRefreshToken(
  refreshToken: string | undefined,
  remember: boolean,
  userName?: string,
): void {
  if (!remember || !refreshToken || !userName) {
    revokeRefreshSession();
    clearRefreshToken();
    return;
  }
  setRefreshToken(refreshToken);
  rememberLoginSession(true, userName);
}

/** 刷新策略依赖的传输层能力 */
export interface TokenRefreshTransport {
  getAccessToken(): string | null;
  setAccessToken(token: string, expireIn?: number): void;
  requestRefresh(refreshToken: string, userName: string): Promise<LoginResult | null | undefined>;
}

/**
 * 创建共享请求层使用的刷新策略。
 *
 * @param transport 令牌读写与 `/Auth/Refresh` 传输
 * @returns 共享包可用的刷新策略
 */
export function createTokenRefreshPolicy(transport: TokenRefreshTransport): TokenRefreshOptions {
  return {
    isEnabled: () =>
      isRefreshSessionEligible() && !!getRefreshToken() && !!getRefreshUserName(),
    getSessionKey: () => getRefreshGeneration(),
    async refresh(): Promise<void> {
      const generation = getRefreshGeneration();
      const previousToken = transport.getAccessToken();
      const refreshToken = getRefreshToken();
      const userName = getRefreshUserName();
      if (!refreshToken || !userName || !isRefreshSessionEligible()) {
        throw new Error('Refresh session unavailable');
      }

      const data = await transport.requestRefresh(refreshToken, userName);
      if (!data?.accessToken) throw new Error('Invalid refresh response');

      // 退出、换账号或取消记住后，迟到的刷新结果不能复活旧登录
      if (
        generation !== getRefreshGeneration() ||
        previousToken !== transport.getAccessToken() ||
        refreshToken !== getRefreshToken() ||
        !isRefreshSessionEligible()
      ) {
        throw new Error('Refresh session changed');
      }

      transport.setAccessToken(data.accessToken, data.expireIn);
      if (data.refreshToken) setRefreshToken(data.refreshToken);
    },
  };
}
