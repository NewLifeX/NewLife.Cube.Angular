import { Injectable, computed, signal } from '@angular/core';
import { clearPageMetaCache, type SiteConfig } from '@newlifex/cube';
import { ApiService } from './api.service';
import { I18nService } from './i18n.service';
import { UserService } from './user.service';
import { DirtyStateService } from './dirty-state.service';
import { applyDocumentLanguage } from '../utils/i18n';
import { loadLanguage, saveLanguage } from '../utils/auth';
import { DENSITY_STORAGE_KEY, parseDensity, type DisplayDensity } from '../utils/density';
import { THEME_KEY, fetchSiteDefaultTheme, loadDarkMode } from '../utils/theme';

export { loadDarkMode } from '../utils/theme';

const LAYOUT_KEY = 'cube.angular.layout';
const DARK_LINK_ID = 'cube-dark-theme';
const DARK_CSS = 'ng-zorro-antd.dark.min.css';

/** 布局模式 */
export type LayoutMode = 'side' | 'top' | 'mix';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 读取布局偏好 */
export function loadLayoutMode(): LayoutMode {
  try {
    const saved = storage()?.getItem(LAYOUT_KEY);
    if (saved === 'top' || saved === 'mix' || saved === 'side') return saved;
  } catch {
    /* 隐私模式 */
  }
  return 'side';
}

@Injectable({ providedIn: 'root' })
export class AppService {
  private _collapsed = signal(false);
  private _darkMode = signal(loadDarkMode());
  private _siteConfig = signal<SiteConfig | null>(null);
  private _layout = signal<LayoutMode>(loadLayoutMode());
  private _density = signal<DisplayDensity>(parseDensity(storage()?.getItem(DENSITY_STORAGE_KEY)));
  private _skinSettingLoaded = false;

  readonly collapsed = this._collapsed.asReadonly();
  readonly darkMode = this._darkMode.asReadonly();
  readonly siteConfig = this._siteConfig.asReadonly();
  readonly layout = this._layout.asReadonly();
  readonly density = this._density.asReadonly();
  /** 当前语言（与 I18nService 同步） */
  readonly language = computed(() => this.i18n.lang());
  readonly dir = computed(() => this.i18n.dir());
  readonly rtl = computed(() => this.i18n.rtl());

  constructor(
    private api: ApiService,
    public i18n: I18nService,
    private userService: UserService,
    private dirty: DirtyStateService,
  ) {}

  /** 应用首屏主题（main.ts 启动时调用一次） */
  initTheme() {
    this.applyDarkMode(this._darkMode());
    this.applyDensity(this._density());
    applyDocumentLanguage(this.i18n.lang());
    if (loadLanguage() !== this.i18n.lang()) saveLanguage(loadLanguage() ? this.i18n.lang() : '');
  }

  /**
   * 设置列表显示密度并持久化。
   *
   * @param value 紧凑/适中/宽松
   */
  setDensity(value: DisplayDensity | string) {
    const normalized = parseDensity(value);
    this._density.set(normalized);
    try {
      storage()?.setItem(DENSITY_STORAGE_KEY, normalized);
    } catch {
      /* 隐私模式忽略 */
    }
    this.applyDensity(normalized);
  }

  toggleCollapsed() {
    this._collapsed.update((v) => !v);
  }

  toggleDarkMode() {
    this.setDarkMode(!this._darkMode());
  }

  setDarkMode(dark: boolean, persist = true) {
    this._darkMode.set(dark);
    if (persist) {
      try {
        storage()?.setItem(THEME_KEY, dark ? 'dark' : 'light');
      } catch {
        /* 隐私模式忽略 */
      }
    }
    this.applyDarkMode(dark);
  }

  /** 切换布局：侧边 / 顶部 / 混合 */
  setLayout(mode: LayoutMode) {
    this._layout.set(mode);
    try {
      storage()?.setItem(LAYOUT_KEY, mode);
    } catch {
      /* 隐私模式忽略 */
    }
    if (mode !== 'side') this._collapsed.set(false);
  }

  /** 切换界面语言：即时切换词表；无未保存表单时整页刷新让后端文案同步 */
  setLanguage(language: string, tenant?: string) {
    this.i18n.setLanguage(language);
    applyDocumentLanguage(this.i18n.lang());
    saveLanguage(language ? this.i18n.lang() : '');
    clearPageMetaCache();
    void this.fetchSiteConfig(tenant);
    if (this.userService.isLoggedIn()) void this.userService.fetchMenus().catch(() => undefined);
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('cube:language-changed'));
    // 有脏表单时保持当前页面（词表已即时切换），避免丢失输入
    if (typeof window !== 'undefined' && !this.dirty.hasDirty) {
      window.setTimeout(() => window.location.reload(), 60);
    }
  }

  /** 取词 */
  t(key: string, ...args: unknown[]): string {
    return this.i18n.t(key, ...args);
  }

  /**
   * 读取站点配置并应用品牌、语言默认值与选项。
   *
   * @param tenant 登录页选中的租户标识；为空时由服务端按当前上下文解析
   */
  async fetchSiteConfig(tenant?: string) {
    try {
      const res = await this.api.site.getSite(tenant);
      if (res.data) {
        this._siteConfig.set(res.data);
        this.i18n.mergeOptions(res.data.language?.options ?? []);
        this.i18n.applySiteLanguage(res.data.language);
      }
    } catch {
      /* 站点配置加载失败不阻塞页面 */
    }
  }

  /**
   * 读取 Angular 皮肤专属设置，仅在用户未主动保存主题偏好时应用站点默认明暗主题。
   * 站点默认值不写入本地存储；读取失败沿用浏览器偏好，不阻塞页面。
   */
  async fetchSkinSetting() {
    if (this._skinSettingLoaded) return;
    this._skinSettingLoaded = true;
    await fetchSiteDefaultTheme(
      () => this.api.api.client.get<unknown>('/api/Admin/Angular'),
      dark => this.setDarkMode(dark, false),
    );
  }

  private applyDarkMode(dark: boolean) {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('dark-theme', dark);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');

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

  private applyDensity(value: DisplayDensity) {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-cube-density', value);
  }
}
