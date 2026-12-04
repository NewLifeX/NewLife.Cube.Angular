/**
 * 通知数据归一与 SSE 事件解析。
 *
 * 后端 `/Notify/*` 返回 NotificationRecord 的 ToItem/ToModel 结构（camelCase），
 * SSE 事件为 `event: notification|count` + JSON data。这里只做纯数据转换。
 */

/** 通知条目 */
export interface NotificationItem {
  id: number;
  bizId: string;
  shared: boolean;
  title: string;
  content: string;
  category: string;
  level: string;
  link: string;
  read: boolean;
  readTime?: string;
  readChannel?: string;
  handled: boolean;
  handledBy?: string;
  handledTime?: string;
  createTime?: string;
}

/** SSE 事件 */
export interface NotifyStreamEvent {
  type: 'notification' | 'count' | 'unknown';
  item?: NotificationItem;
  count?: number;
  raw: string;
}

/** 通知分类 */
export const NOTIFY_CATEGORIES = ['System', 'Business', 'Security', 'Task', 'Marketing'] as const;

/** 渠道 */
export const NOTIFY_CHANNELS = [
  { value: 'InApp', key: 'notify.channel.inApp' },
  { value: 'Mail', key: 'notify.channel.mail' },
  { value: 'Sms', key: 'notify.channel.sms' },
  { value: 'AppPush', key: 'notify.channel.appPush' },
] as const;

/** 布尔归一 */
function bool(value: unknown): boolean {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 'True';
}

/** 字段大小写不敏感取值 */
function pick(source: Record<string, unknown>, name: string): unknown {
  if (name in source) return source[name];
  const lower = name.toLowerCase();
  const key = Object.keys(source).find((item) => item.toLowerCase() === lower);
  return key ? source[key] : undefined;
}

/** 归一化通知条目 */
export function normalizeNotification(raw: unknown): NotificationItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const id = Number(pick(source, 'id') ?? 0);
  if (!Number.isFinite(id) || id <= 0) return null;
  return {
    id,
    bizId: String(pick(source, 'bizId') ?? ''),
    shared: bool(pick(source, 'shared')),
    title: String(pick(source, 'title') ?? ''),
    content: String(pick(source, 'content') ?? ''),
    category: String(pick(source, 'category') ?? 'System'),
    level: String(pick(source, 'level') ?? 'Info'),
    link: String(pick(source, 'link') ?? ''),
    read: bool(pick(source, 'read')),
    readTime: pick(source, 'readTime') as string | undefined,
    readChannel: pick(source, 'readChannel') as string | undefined,
    handled: bool(pick(source, 'handled')),
    handledBy: pick(source, 'handledBy') as string | undefined,
    handledTime: pick(source, 'handledTime') as string | undefined,
    createTime: pick(source, 'createTime') as string | undefined,
  };
}

/** 归一化通知数组 */
export function normalizeNotifications(raw: unknown): NotificationItem[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)
    ? (raw as { items: unknown[] }).items
    : [];
  return list.map(normalizeNotification).filter((item): item is NotificationItem => !!item);
}

/** 未读数归一：支持 `{count}` / 数字 / 数组 */
export function normalizeUnreadCount(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.max(0, Math.trunc(raw)) : 0;
  if (raw && typeof raw === 'object') {
    const value = (raw as { count?: unknown }).count;
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  }
  return 0;
}

/** 解析单条 SSE 消息（一个事件块） */
export function parseStreamEvent(block: string): NotifyStreamEvent {
  const text = block ?? '';
  let event = '';
  const data: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).trim());
    else if (event === '' && line.startsWith('{')) data.push(line);
  }
  const raw = data.join('\n');
  if (event === 'count') {
    let count = 0;
    try {
      count = normalizeUnreadCount(JSON.parse(raw) as unknown);
    } catch {
      count = normalizeUnreadCount(raw);
    }
    return { type: 'count', count, raw };
  }
  if (event === 'notification' || raw.includes('"title"')) {
    try {
      const item = normalizeNotification(JSON.parse(raw) as unknown);
      if (item) return { type: 'notification', item, raw };
    } catch {
      /* 非法 JSON 忽略 */
    }
  }
  return { type: 'unknown', raw };
}

/** 拆分 SSE 缓冲区为完整事件块，返回 [事件块, 剩余缓冲] */
export function splitStreamBuffer(buffer: string): { blocks: string[]; rest: string } {
  const text = buffer ?? '';
  const parts = text.split(/\r?\n\r?\n/);
  const rest = parts.pop() ?? '';
  return { blocks: parts.filter((item) => item.trim().length > 0), rest };
}

/** 通知等级对应的颜色 */
export function notifyLevelColor(level?: string | null): string {
  switch ((level ?? '').toLowerCase()) {
    case 'error':
    case 'fatal':
    case 'danger':
      return 'error';
    case 'warning':
    case 'warn':
      return 'warning';
    case 'success':
      return 'success';
    case 'info':
    case 'notice':
    default:
      return 'processing';
  }
}

/** 通知分类对应的图标 */
export function notifyCategoryIcon(category?: string | null): string {
  switch ((category ?? '').toLowerCase()) {
    case 'security':
      return 'safety-certificate';
    case 'task':
      return 'schedule';
    case 'business':
      return 'fund';
    case 'marketing':
      return 'gift';
    default:
      return 'notification';
  }
}

/** 通知分组：今天 / 昨天 / 更早 */
export function notifyTimeGroup(dateText?: string | null): 'today' | 'yesterday' | 'earlier' | 'unknown' {
  if (!dateText) return 'unknown';
  const date = new Date(String(dateText).replace(' ', 'T'));
  if (Number.isNaN(date.getTime())) return 'unknown';
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = date.getTime();
  if (time >= start) return 'today';
  if (time >= start - 86_400_000) return 'yesterday';
  return 'earlier';
}

/** 设备注册载荷：优先使用浏览器指纹 */
export function buildDevicePayload(platform = 'web'): { deviceId: string; platform: string } {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  let deviceId = '';
  try {
    const key = 'cube.deviceId';
    deviceId = localStorage.getItem(key) ?? '';
    if (!deviceId) {
      deviceId = random;
      localStorage.setItem(key, deviceId);
    }
  } catch {
    deviceId = random;
  }
  return { deviceId, platform };
}
