import { Injectable, signal } from '@angular/core';
import type { SiteConfig } from '@newlifex/cube';
import { ApiService } from './api.service';
import { loadLanguage, saveLanguage } from '../utils/auth';

const THEME_KEY = 'cube.angular.theme';
const DARK_LINK_ID = 'cube-dark-theme';
const DARK_CSS = 'ng-zorro-antd.dark.min.css';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 读取主题偏好；缺省跟随系统 */
export function loadDarkMode(): boolean {
  try {
    const saved = storage()?.getItem(THEME_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

@Injectable({ providedIn: 'root' })
export class AppService {
  private _collapsed = signal(false);
  private _darkMode = signal(loadDarkMode());
  private _siteConfig = signal<SiteConfig | null>(null);
  private _language = signal(loadLanguage());

  readonly collapsed = this._collapsed.asReadonly();
  readonly darkMode = this._darkMode.asReadonly();
  readonly siteConfig = this._siteConfig.asReadonly();
  readonly language = this._language.asReadonly();

  constructor(private api: ApiService) {}

  /** 应用首屏主题（main.ts 启动时调用一次） */
  initTheme() {
    this.applyDarkMode(this._darkMode());
  }

  toggleCollapsed() {
    this._collapsed.update((v) => !v);
  }

  toggleDarkMode() {
    this.setDarkMode(!this._darkMode());
  }

  setDarkMode(dark: boolean) {
    this._darkMode.set(dark);
    try {
      storage()?.setItem(THEME_KEY, dark ? 'dark' : 'light');
    } catch {
      /* 隐私模式忽略 */
    }
    this.applyDarkMode(dark);
  }

  /** 切换界面语言：服务端按 Accept-Language 返回菜单/元数据，刷新后生效 */
  setLanguage(language: string) {
    saveLanguage(language);
    this._language.set(language);
    window.location.reload();
  }

  async fetchSiteConfig() {
    try {
      const res = await this.api.site.getSite();
      if (res.data) {
        this._siteConfig.set(res.data);
        if (!this._language()) this._language.set(res.data.language?.current ?? '');
      }
    } catch {
      /* 站点配置加载失败不阻塞页面 */
    }
  }

  private applyDarkMode(dark: boolean) {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('dark-theme', dark);

    let link = document.getElementById(DARK_LINK_ID) as HTMLLinkElement | null;
    if (dark) {
      if (!link) {
        link = document.createElement('link');
        link.id = DARK_LINK_ID;
        link.rel = 'stylesheet';
        link.href = DARK_CSS;
        document.head.appendChild(link);
      }
    } else if (link) {
      link.remove();
    }
  }
}
