/**
 * 单点登录 / OAuth 回跳解析。
 *
 * 后端 SSO 回跳有多种携带令牌的方式：
 * - 片段：`#token=xxx`（部分实现）、`#access_token=xxx&token_type=bearer`
 * - 查询串：`?token=xxx`
 * - 未绑定：回跳 `?oauthToken=xxx` 或 `#oauth_token=xxx`，需要进入注册补全
 * - 失败：`?error=access_denied&error_description=...`
 * 这里统一解析，登录页只负责消费结果。
 */

/** 回跳结果 */
export interface OAuthCallback {
  /** 已绑定的访问令牌 */
  accessToken: string;
  /** SSO 回跳附带的刷新令牌（与访问令牌一起轮换） */
  refreshToken: string;
  /** 刷新令牌归属用户名 */
  userName: string;
  /** 未绑定的 OAuth 临时令牌（进入回跳注册） */
  oauthToken: string;
  /** 第三方平台名 */
  provider: string;
  /** 错误码 */
  error: string;
  /** 错误描述 */
  errorDescription: string;
  /** 回跳后应清理的地址（去掉凭据） */
  cleanUrl: string;
}

const TOKEN_KEYS = ['token', 'access_token', 'accessToken', 'jwt'];
const REFRESH_KEYS = ['refresh_token', 'refreshToken'];
const USER_KEYS = ['u', 'userName', 'user_name', 'user'];
const OAUTH_KEYS = ['oauthToken', 'oauth_token', 'pendingToken', 'bindToken'];
const ERROR_KEYS = ['error', 'error_code', 'errCode'];
const DESC_KEYS = ['error_description', 'errorDescription', 'error_message', 'errMsg', 'message'];
const PROVIDER_KEYS = ['provider', 'platform', 'source'];

function parseQuery(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(text)) result[key] = value;
  return result;
}

function pick(params: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const value = params[key];
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

/**
 * 解析回跳地址。
 * @param url 完整地址或仅片段/查询串
 */
export function parseOAuthCallback(url: string): OAuthCallback {
  const text = url ?? '';
  const hashIndex = text.indexOf('#');
  const queryIndex = text.indexOf('?');
  const hash = hashIndex >= 0 ? text.slice(hashIndex + 1) : '';
  const search = queryIndex >= 0 ? text.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined) : '';

  const params = { ...parseQuery(search), ...parseQuery(hash) };
  const accessToken = pick(params, TOKEN_KEYS);
  const refreshToken = pick(params, REFRESH_KEYS);
  const userName = pick(params, USER_KEYS);
  // 片段里的 `token=` 可能带 JWT 前缀，保持原样
  const oauthToken = pick(params, OAUTH_KEYS);
  const error = pick(params, ERROR_KEYS);
  const errorDescription = pick(params, DESC_KEYS);

  const path = text.split(/[?#]/)[0] || '/login';
  // 清理凭据参数，保留 redirect 等其它查询参数，避免登录后丢失回跳目标
  const remaining = new URLSearchParams(search);
  for (const key of [
    ...TOKEN_KEYS,
    ...REFRESH_KEYS,
    ...USER_KEYS,
    ...OAUTH_KEYS,
    ...ERROR_KEYS,
    ...DESC_KEYS,
    ...PROVIDER_KEYS,
  ]) {
    remaining.delete(key);
  }
  const rest = remaining.toString();
  const cleanUrl = rest ? `${path}?${rest}` : path;

  return {
    accessToken,
    refreshToken,
    userName,
    oauthToken,
    provider: pick(params, PROVIDER_KEYS),
    error,
    errorDescription,
    cleanUrl,
  };
}

/** 是否需要处理回跳（有令牌、OAuth 令牌或错误） */
export function hasOAuthCallback(url: string): boolean {
  const parsed = parseOAuthCallback(url);
  return !!(parsed.accessToken || parsed.oauthToken || parsed.error);
}

/** OAuth 注册分类（后端 register.category） */
export const OAUTH_CATEGORY = 'oauth';

/** 判断注册是否走 OAuth 回跳 */
export function isOAuthRegister(category?: string | null): boolean {
  return (category ?? '').trim().toLowerCase() === OAUTH_CATEGORY;
}

/** 构建第三方登录跳转地址（回跳指向当前站点） */
export function buildSsoLoginUrl(provider: string, returnUrl?: string | null): string {
  const name = encodeURIComponent((provider ?? '').trim());
  const base = `/Sso/Login/${name}`;
  if (!returnUrl) return base;
  return `${base}?r=${encodeURIComponent(returnUrl)}`;
}

/** 构建解绑地址（后端 /Sso/UnBind/{provider}） */
export function buildSsoUnbindUrl(provider: string): string {
  return `/Sso/UnBind/${encodeURIComponent((provider ?? '').trim())}`;
}
