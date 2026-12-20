/**
 * 列表分享：读取路由上的分享凭据/锁定查询条件，解析后端返回的分享链接。
 */

/** 后端返回的列表分享结果 */
export interface ListShareResult {
  /** 已补全为可复制绝对地址的分享链接 */
  url: string;
  /** 过期时间（服务端格式） */
  expire: string;
  /** 分享凭据；只通过 X-Share 请求头发送 */
  token: string;
}

/** 分享链接里不属于查询条件的凭据/分页字段 */
const SHARE_SKIP_KEYS = new Set([
  'token',
  'share',
  'access_token',
  'refresh_token',
  'authorization',
  'act',
  'pageindex',
  'pagesize',
  'sort',
  'desc',
]);

/**
 * 从路由查询值读取分享凭据（数组取第一项）。
 *
 * @param value 查询参数值
 * @returns 分享凭据；不是字符串时返回空串
 */
export function readShareToken(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? raw : '';
}

/**
 * 读取分享链接锁定的查询条件：去掉凭据、分页与空值。
 *
 * @param query 路由查询参数
 * @returns 锁定查询条件（新对象）
 */
export function readShareQuery(query: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!query) return out;
  for (const [key, raw] of Object.entries(query)) {
    if (SHARE_SKIP_KEYS.has(key.toLowerCase()) || key.startsWith('_')) continue;
    const item = Array.isArray(raw) ? raw[0] : raw;
    if (item === undefined || item === null || item === '') continue;
    out[key] = item;
  }
  return out;
}

/**
 * 把后端返回的页面路径补成可复制的绝对地址。
 *
 * @param path 页面路径或绝对地址
 * @param origin 站点源
 * @returns 绝对地址；path 为空时返回空串
 */
export function toAbsoluteShareUrl(path: string, origin: string): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const base = (origin ?? '').replace(/\/$/, '');
  return base + (path.startsWith('/') ? path : `/${path}`);
}

/**
 * 从分享接口业务体里读取链接，缺 url 或 token 返回 null。
 *
 * @param res 接口业务体（支持 ApiResponse 信封或直接数据）
 * @param origin 站点源
 * @returns 分享结果
 */
export function readSharePayload(res: unknown, origin = ''): ListShareResult | null {
  if (!res || typeof res !== 'object') return null;
  const body = res as { data?: unknown; url?: unknown; expire?: unknown; token?: unknown };
  const data = (body.data && typeof body.data === 'object' ? body.data : body) as {
    url?: unknown;
    expire?: unknown;
    token?: unknown;
  };
  const url = typeof data.url === 'string' ? data.url : '';
  const token = typeof data.token === 'string' ? data.token : '';
  if (!url || !token) return null;
  return {
    url: toAbsoluteShareUrl(url, origin),
    expire: data.expire == null ? '' : String(data.expire),
    token,
  };
}
