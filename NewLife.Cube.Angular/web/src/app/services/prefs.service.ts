import { Injectable } from '@angular/core';
import { applyColumnPrefs, buildColumnPrefs, emptyColumnPrefs, normalizeColumnPrefs, type ColumnPrefs } from '../utils/columns';
import { ApiService } from './api.service';

const STORAGE_PREFIX = 'cube.angular.columns.';
const PAGE_KIND = 'Angular';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class PrefsService {
  private cache = new Map<string, ColumnPrefs>();

  constructor(private api: ApiService) {}

  /** 读取列偏好：localStorage 先回显，登录用户优先取后端用户级配置 */
  async loadColumns(path: string): Promise<ColumnPrefs> {
    if (!path) return emptyColumnPrefs();
    const cached = this.cache.get(path);
    if (cached) return cached;

    const local = this.loadLocal(path);
    try {
      const res = await this.api.config.getPageSetting(PAGE_KIND, path);
      const server = normalizeColumnPrefs(res.data);
      const prefs = server.order.length || server.hidden.length ? server : local;
      this.cache.set(path, prefs);
      this.saveLocal(path, prefs);
      return prefs;
    } catch {
      this.cache.set(path, local);
      return local;
    }
  }

  /** 保存列偏好：写入后端用户级配置，同时缓存到本地 */
  async saveColumns(path: string, prefs: ColumnPrefs): Promise<void> {
    if (!path) return;
    this.cache.set(path, prefs);
    this.saveLocal(path, prefs);
    try {
      await this.api.config.savePageSetting(PAGE_KIND, path, { ...prefs });
    } catch {
      /* 后端不可用时至少保留本地偏好 */
    }
  }

  /** 清空缓存（切换用户/租户后调用） */
  clear(): void {
    this.cache.clear();
  }

  /** 应用偏好到字段 */
  apply(fields: Parameters<typeof applyColumnPrefs>[0], prefs: ColumnPrefs) {
    return applyColumnPrefs(fields, prefs);
  }

  /** 由字段与隐藏集合构建偏好 */
  build(fields: Parameters<typeof buildColumnPrefs>[0], hidden: string[]) {
    return buildColumnPrefs(fields, hidden);
  }

  private loadLocal(path: string): ColumnPrefs {
    try {
      const raw = storage()?.getItem(STORAGE_PREFIX + path);
      return raw ? normalizeColumnPrefs(JSON.parse(raw)) : emptyColumnPrefs();
    } catch {
      return emptyColumnPrefs();
    }
  }

  private saveLocal(path: string, prefs: ColumnPrefs): void {
    try {
      storage()?.setItem(STORAGE_PREFIX + path, JSON.stringify(prefs));
    } catch {
      /* 隐私模式忽略 */
    }
  }
}
