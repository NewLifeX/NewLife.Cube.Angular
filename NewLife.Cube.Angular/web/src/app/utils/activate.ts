/**
 * 账号激活链接与验证码激活的参数解析。
 *
 * 后端激活链接形如 `/activate?token=xxx&account=138****8888&channel=Sms`，
 * 也可能把参数放在片段（邮件客户端常把 `?` 后面的内容截断）。这里统一兜底。
 */

/** 激活参数 */
export interface ActivateParams {
  /** 链接令牌 */
  token: string;
  /** 账号（手机/邮箱/用户名），可能已脱敏 */
  account: string;
  /** 渠道：Sms / Mail */
  channel: 'Sms' | 'Mail';
}

function parse(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of new URLSearchParams(text)) result[key] = value;
  return result;
}

/**
 * 从查询串/片段解析激活参数。
 * @param search 形如 `?token=..&account=..` 或 `#token=..`
 */
export function parseActivateParams(search: string): ActivateParams {
  const text = (search ?? '').replace(/^[?#]/, '');
  const params = parse(text);
  // 兼容 `#/activate?token=` 形式的片段路由
  const nested = text.includes('?') ? parse(text.slice(text.indexOf('?') + 1)) : {};
  const merged = { ...nested, ...params };
  const channel = /^sms|mobile$/i.test(merged['channel'] ?? '') ? 'Sms' : 'Mail';
  return {
    token: merged['token'] ?? merged['code'] ?? '',
    account: merged['account'] ?? merged['username'] ?? merged['mail'] ?? merged['mobile'] ?? '',
    channel,
  };
}

/** 账号脱敏：手机保留前三后四，邮箱保留首字符与域名 */
export function maskAccount(account: string): string {
  const text = (account ?? '').trim();
  if (!text) return '';
  if (text.includes('@')) {
    const [name, domain] = text.split('@');
    const head = name.slice(0, 1) || '*';
    return `${head}***@${domain}`;
  }
  if (/^\+?\d{6,}$/.test(text)) {
    return `${text.slice(0, 3)}****${text.slice(-4)}`;
  }
  if (text.length <= 2) return text.slice(0, 1) + '*';
  return `${text.slice(0, 1)}***${text.slice(-1)}`;
}

/** 猜测验证码渠道 */
export function guessChannel(account: string): 'Sms' | 'Mail' {
  return (account ?? '').includes('@') ? 'Mail' : 'Sms';
}

/** 激活失败原因归一（用于页面提示） */
export function activateErrorMessage(error: unknown): 'expired' | 'not-found' | 'unknown' {
  const message = error instanceof Error ? error.message : String(error ?? '');
  if (/expired|过期|失效|超时/i.test(message)) return 'expired';
  if (/not found|不存在|无效|invalid/i.test(message)) return 'not-found';
  return 'unknown';
}
