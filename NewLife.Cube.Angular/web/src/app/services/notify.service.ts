import { Injectable, signal } from '@angular/core';
import type { ApiResponse } from '@newlifex/cube';
import { ApiService } from './api.service';
import {
  buildDevicePayload,
  normalizeNotification,
  normalizeNotifications,
  normalizeUnreadCount,
  parseStreamEvent,
  splitStreamBuffer,
  type NotificationItem,
} from '../utils/notify';

/** 通知分页查询参数 */
export interface NotifyQuery {
  pageIndex?: number;
  pageSize?: number;
  category?: string;
  read?: boolean | null;
  start?: string;
  end?: string;
  key?: string;
}

/** 通知分页结果 */
export interface NotifyPage {
  items: NotificationItem[];
  total: number;
  pageIndex: number;
  pageSize: number;
}

/** 分类偏好 */
export interface NotifyPreference {
  category: string;
  channels: string;
}

/** SSE 回调 */
export interface NotifyStreamHandlers {
  onNotification: (item: NotificationItem) => void;
  onCount: (count: number) => void;
  onStateChange?: (online: boolean) => void;
}

/**
 * 通知服务（共享包未封装，按 /Notify/* 现有端点实现）。
 *
 * SSE 使用一次性票据（`/Notify/StreamTicket` + `/Notify/Stream?ticket=`），
 * 访问令牌不进 URL；断线按 3/5/10/30 秒退避重连，超过 3 次失败后切换
 * `/Notify/Incremental` 轮询兜底。
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  /** 未读数（铃铛共享） */
  readonly unread = signal(0);
  /** 实时连接状态 */
  readonly online = signal(false);
  /** 最近消息（铃铛下拉，实时更新） */
  readonly recentItems = signal<NotificationItem[]>([]);
  /** 最后一条实时消息（通知页据此增量刷新） */
  readonly lastEvent = signal<NotificationItem | null>(null);

  private source: EventSource | null = null;
  private handlers: NotifyStreamHandlers | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private attempts = 0;
  private lastId = 0;
  private closed = true;

  constructor(private api: ApiService) {}

  private get client() {
    return this.api.api.client;
  }

  /** 未读数 */
  async count(): Promise<number> {
    const res = await this.client.get<ApiResponse<{ count: number }>>('/Notify/Count');
    const value = normalizeUnreadCount(res.data?.data);
    this.unread.set(value);
    return value;
  }

  /** 最近未读（铃铛下拉） */
  async recent(size = 10): Promise<NotificationItem[]> {
    const res = await this.client.get<ApiResponse<unknown>>('/Notify/Recent', { params: { size } });
    const list = normalizeNotifications(res.data?.data);
    this.recentItems.set(list);
    return list;
  }

  /** 分页查询 */
  async list(query: NotifyQuery = {}): Promise<NotifyPage> {
    const params: Record<string, unknown> = {
      pageIndex: query.pageIndex ?? 0,
      pageSize: query.pageSize ?? 20,
    };
    if (query.category) params['category'] = query.category;
    if (query.read !== null && query.read !== undefined) params['read'] = query.read;
    if (query.start) params['start'] = query.start;
    if (query.end) params['end'] = query.end;
    if (query.key) params['key'] = query.key;
    const res = await this.client.get<ApiResponse<{ items?: unknown; totalCount?: number; pageIndex?: number; pageSize?: number; PageIndex?: number; PageSize?: number; TotalCount?: number }>>(
      '/Notify/List',
      { params },
    );
    const data = res.data?.data;
    return {
      items: normalizeNotifications(data?.items),
      total: Number(data?.totalCount ?? data?.TotalCount ?? 0),
      pageIndex: Number(data?.pageIndex ?? data?.PageIndex ?? params['pageIndex']),
      pageSize: Number(data?.pageSize ?? data?.PageSize ?? params['pageSize']),
    };
  }

  /** 详情 */
  async detail(id: number): Promise<NotificationItem | null> {
    const res = await this.client.get<ApiResponse<unknown>>('/Notify/Detail', { params: { id } });
    return normalizeNotification(res.data?.data);
  }

  /** 标记已读 */
  async markRead(id: number, bizId?: string): Promise<void> {
    await this.client.post('/Notify/Read', { id, bizId: bizId ?? '', channel: 'InApp' });
    await this.count().catch(() => undefined);
  }

  /** 全部已读 */
  async markAllRead(): Promise<number> {
    const res = await this.client.post<ApiResponse<{ count: number }>>('/Notify/ReadAll');
    const value = normalizeUnreadCount(res.data?.data);
    this.unread.set(0);
    return value;
  }

  /** 处理 */
  async handle(bizId: string, result = 'handled'): Promise<void> {
    await this.client.post('/Notify/Handle', { bizId, result });
    await this.count().catch(() => undefined);
  }

  /** 删除 */
  async remove(id: number): Promise<void> {
    await this.client.post('/Notify/Delete', { id });
    await this.count().catch(() => undefined);
  }

  /** 增量拉取（轮询兜底） */
  async incremental(lastId = 0, size = 20): Promise<NotificationItem[]> {
    const res = await this.client.get<ApiResponse<unknown>>('/Notify/Incremental', { params: { lastId, size } });
    return normalizeNotifications(res.data?.data);
  }

  /** 分类偏好 */
  async preferences(): Promise<NotifyPreference[]> {
    const res = await this.client.get<ApiResponse<{ category?: string; channels?: string }[]>>('/Notify/Preferences');
    return (res.data?.data ?? []).map((item) => ({
      category: item.category ?? '',
      channels: item.channels ?? '',
    }));
  }

  /** 保存偏好 */
  async savePreference(category: string, channels: string): Promise<void> {
    await this.client.post('/Notify/SavePreferences', { category, channels });
  }

  /** 注册设备 */
  async registerDevice(): Promise<void> {
    await this.client.post('/Notify/RegisterDevice', buildDevicePayload());
  }

  /** 注销设备 */
  async unregisterDevice(): Promise<void> {
    await this.client.post('/Notify/UnregisterDevice', buildDevicePayload());
  }

  /** 打开实时流 */
  async startStream(handlers: NotifyStreamHandlers): Promise<void> {
    // 已连接时只替换回调，避免通知页与铃铛各开一条 SSE
    if (!this.closed && (this.source || this.pollTimer)) {
      this.handlers = handlers;
      return;
    }
    this.handlers = handlers;
    this.closed = false;
    await this.connect();
  }

  /** 关闭实时流并清空定时器 */
  stopStream(): void {
    this.closed = true;
    this.handlers = null;
    this.cleanup();
    this.online.set(false);
  }

  private cleanup() {
    this.source?.close();
    this.source = null;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.reconnectTimer = null;
    this.pollTimer = null;
  }

  private async connect(): Promise<void> {
    if (this.closed) return;
    this.cleanup();
    let ticket = '';
    try {
      const res = await this.client.post<ApiResponse<{ ticket: string }>>('/Notify/StreamTicket');
      ticket = res.data?.data?.ticket ?? '';
    } catch {
      ticket = '';
    }
    if (!ticket || typeof EventSource === 'undefined') {
      this.startPolling();
      return;
    }

    const url = `/Notify/Stream?ticket=${encodeURIComponent(ticket)}${this.lastId ? `&lastId=${this.lastId}` : ''}`;
    const source = new EventSource(url);
    this.source = source;

    source.onopen = () => {
      this.attempts = 0;
      this.stopPolling();
      this.online.set(true);
      this.handlers?.onStateChange?.(true);
    };

    const handle = (event: MessageEvent<string>) => {
      const parsed = parseStreamEvent(`event: ${event.type}\ndata: ${event.data}`);
      if (parsed.type === 'notification' && parsed.item) {
        this.lastId = Math.max(this.lastId, parsed.item.id);
        this.lastEvent.set(parsed.item);
        this.recentItems.update((list) => [parsed.item!, ...list.filter((row) => row.id !== parsed.item!.id)].slice(0, 10));
        this.handlers?.onNotification(parsed.item);
      } else if (parsed.type === 'count' && typeof parsed.count === 'number') {
        this.unread.set(parsed.count);
        this.handlers?.onCount(parsed.count);
      }
    };
    source.addEventListener('notification', handle as EventListener);
    source.addEventListener('count', handle as EventListener);
    source.onmessage = handle;

    source.onerror = () => {
      source.close();
      this.source = null;
      if (this.closed) return;
      this.online.set(false);
      this.handlers?.onStateChange?.(false);
      this.attempts += 1;
      if (this.attempts > 3) {
        this.startPolling();
        return;
      }
      const delay = [3000, 5000, 10000][Math.min(this.attempts - 1, 2)];
      this.reconnectTimer = setTimeout(() => void this.connect(), delay);
    };
  }

  /** 轮询兜底：每 15 秒增量拉取并更新未读数 */
  private startPolling(): void {
    if (this.pollTimer || this.closed) return;
    this.online.set(false);
    this.handlers?.onStateChange?.(false);
    const tick = async () => {
      if (this.closed) return;
      try {
        const items = await this.incremental(this.lastId, 20);
        for (const item of items) {
          this.lastId = Math.max(this.lastId, item.id);
          this.lastEvent.set(item);
          this.recentItems.update((list) => [item, ...list.filter((row) => row.id !== item.id)].slice(0, 10));
          this.handlers?.onNotification(item);
        }
        await this.count();
      } catch {
        /* 网络恢复后自动继续 */
      }
    };
    void tick();
    this.pollTimer = setInterval(() => void tick(), 15_000);
  }

  private stopPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }
}
