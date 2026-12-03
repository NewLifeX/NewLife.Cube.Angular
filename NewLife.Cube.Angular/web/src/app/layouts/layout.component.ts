import { Component, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
  closeAllTabs,
  closeOtherTabs,
  closeTab,
  createTab,
  openTab,
  shouldAutoCollapseSidebar,
  type TabItem,
} from '@newlifex/cube';
import type { MenuItem, TenantItem } from '@newlifex/cube';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { NzBreadCrumbModule } from 'ng-zorro-antd/breadcrumb';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDropDownModule } from 'ng-zorro-antd/dropdown';
import { NzAvatarModule } from 'ng-zorro-antd/avatar';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzToolTipModule } from 'ng-zorro-antd/tooltip';
import { FormsModule } from '@angular/forms';
import { AppService } from '../services/app.service';
import { UserService } from '../services/user.service';
import { MenuSearchComponent } from '../components/menu-search.component';
import { AiAssistantComponent } from '../components/ai-assistant.component';
import { findMenuChain } from '../utils/menu-search';

const TABS_KEY = 'cube.angular.tabs';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [
    CommonModule, RouterOutlet, RouterLink, FormsModule,
    NzLayoutModule, NzMenuModule, NzBreadCrumbModule,
    NzButtonModule, NzDropDownModule, NzAvatarModule,
    NzSwitchModule, NzIconModule, NzDrawerModule, NzTagModule,
    NzInputModule, NzToolTipModule,
    MenuSearchComponent, AiAssistantComponent,
  ],
  template: `
    <nz-layout style="min-height: 100vh">
      @if (!isNarrow) {
        <nz-sider nzCollapsible [nzCollapsed]="appService.collapsed()" [nzTrigger]="null" [nzWidth]="220" [nzCollapsedWidth]="48">
          <div class="brand">
            @if (appService.siteConfig()?.logo) {
              <img [src]="appService.siteConfig()!.logo" alt="" class="brand-logo" />
            }
            @if (!appService.collapsed()) {
              <span>{{ appService.siteConfig()?.name || '魔方管理平台' }}</span>
            }
          </div>
          @if (menuSearchEnabled && !appService.collapsed()) {
            <div class="menu-search">
              <input nz-input nzSize="small" [(ngModel)]="menuKeyword" placeholder="搜索菜单（Ctrl+K）" (click)="openSearch()" readonly />
            </div>
          }
          <ul nz-menu nzTheme="dark" nzMode="inline">
            @for (item of displayMenus; track item.id) {
              @if (item.children?.length) {
                <li nz-submenu [nzTitle]="item.displayName || item.name" [nzIcon]="menuIcon(item.icon)">
                  @for (child of item.children; track child.id) {
                    @if (child.children?.length) {
                      <li nz-submenu [nzTitle]="child.displayName || child.name" [nzIcon]="menuIcon(child.icon)">
                        @for (grand of child.children; track grand.id) {
                          <li nz-menu-item (click)="navigateTo(grand.url)">{{ grand.displayName || grand.name }}</li>
                        }
                      </li>
                    } @else {
                      <li nz-menu-item (click)="navigateTo(child.url)">
                        <span nz-icon [nzType]="menuIcon(child.icon)"></span>
                        <span>{{ child.displayName || child.name }}</span>
                      </li>
                    }
                  }
                </li>
              } @else {
                <li nz-menu-item (click)="navigateTo(item.url)">
                  <span nz-icon [nzType]="menuIcon(item.icon)"></span>
                  <span>{{ item.displayName || item.name }}</span>
                </li>
              }
            }
          </ul>
        </nz-sider>
      }

      <nz-drawer [nzVisible]="mobileOpen" nzPlacement="left" [nzWidth]="240" [nzTitle]="appService.siteConfig()?.name || '魔方管理平台'" (nzOnClose)="mobileOpen = false">
        <ng-container *nzDrawerContent>
          <ul nz-menu nzMode="inline">
            @for (item of displayMenus; track item.id) {
              @if (item.children?.length) {
                <li nz-submenu [nzTitle]="item.displayName || item.name" [nzIcon]="menuIcon(item.icon)">
                  @for (child of item.children; track child.id) {
                    @if (child.children?.length) {
                      <li nz-submenu [nzTitle]="child.displayName || child.name" [nzIcon]="menuIcon(child.icon)">
                        @for (grand of child.children; track grand.id) {
                          <li nz-menu-item (click)="navigateTo(grand.url)">{{ grand.displayName || grand.name }}</li>
                        }
                      </li>
                    } @else {
                      <li nz-menu-item (click)="navigateTo(child.url)">
                        <span nz-icon [nzType]="menuIcon(child.icon)"></span>
                        <span>{{ child.displayName || child.name }}</span>
                      </li>
                    }
                  }
                </li>
              } @else {
                <li nz-menu-item (click)="navigateTo(item.url)">
                  <span nz-icon [nzType]="menuIcon(item.icon)"></span>
                  <span>{{ item.displayName || item.name }}</span>
                </li>
              }
            }
          </ul>
        </ng-container>
      </nz-drawer>

      <nz-layout>
        <nz-header class="app-header">
          <div class="header-left">
            <button nz-button nzType="text" (click)="isNarrow ? (mobileOpen = true) : appService.toggleCollapsed()">
              <span nz-icon [nzType]="!isNarrow && !appService.collapsed() ? 'menu-fold' : 'menu-unfold'"></span>
            </button>
            <nz-breadcrumb>
              <nz-breadcrumb-item><a routerLink="/home">首页</a></nz-breadcrumb-item>
              @for (node of breadcrumb; track node.id) {
                <nz-breadcrumb-item>{{ node.title }}</nz-breadcrumb-item>
              }
            </nz-breadcrumb>
          </div>

          <div class="header-right">
            @if (menuSearchEnabled) {
              <button nz-button nzType="text" title="搜索菜单（Ctrl+K）" nz-tooltip="搜索菜单（Ctrl+K）" (click)="openSearch()">
                <span nz-icon nzType="search"></span>
              </button>
            }

            @if (languageOptions.length) {
              <a nz-dropdown [nzDropdownMenu]="languageMenu" nzTrigger="click" class="header-action" title="界面语言" nz-tooltip="界面语言">
                <span nz-icon nzType="global"></span>
                <span class="action-text">{{ languageLabel }}</span>
              </a>
              <nz-dropdown-menu #languageMenu="nzDropdownMenu">
                <ul nz-menu>
                  <li nz-menu-item (click)="changeLanguage('')">跟随系统</li>
                  @for (lang of languageOptions; track lang.name) {
                    <li nz-menu-item [nzSelected]="appService.language() === lang.name" (click)="changeLanguage(lang.name)">
                      {{ lang.nativeName || lang.englishName || lang.name }}
                    </li>
                  }
                </ul>
              </nz-dropdown-menu>
            }

            <button nz-button nzType="text" title="切换主题" [nz-tooltip]="appService.darkMode() ? '切换到浅色' : '切换到深色'" (click)="appService.toggleDarkMode()">
              <span nz-icon [nzType]="appService.darkMode() ? 'bulb' : 'bulb'"></span>
            </button>

            <a nz-dropdown [nzDropdownMenu]="userMenu" nzTrigger="click" class="user-trigger">
              <nz-avatar [nzSrc]="userService.user()?.avatar || undefined" [nzText]="avatarText" nzSize="small"></nz-avatar>
              <span class="user-name">{{ userService.displayName() }}</span>
            </a>
            <nz-dropdown-menu #userMenu="nzDropdownMenu">
              <ul nz-menu>
                <li nz-menu-item (click)="go('/profile')"><span nz-icon nzType="user"></span>个人资料</li>
                <li nz-menu-item (click)="go('/profile/security')"><span nz-icon nzType="lock"></span>安全设置</li>
                @if (tenants.length) {
                  <li nz-menu-item nzDisabled class="menu-caption">切换租户</li>
                  @for (tenant of tenants; track tenant.id) {
                    <li nz-menu-item [nzSelected]="userService.user()?.tenantId === tenant.id" (click)="switchTenant(tenant.id)">
                      {{ tenant.name || tenant.code || tenant.id }}
                    </li>
                  }
                }
                <li nz-menu-divider></li>
                <li nz-menu-item (click)="handleLogout()"><span nz-icon nzType="logout"></span>退出登录</li>
              </ul>
            </nz-dropdown-menu>
          </div>
        </nz-header>

        <nz-content class="layout-content">
          @if (tabs.length > 1) {
            <div class="tab-strip">
              @for (t of tabs; track t.id) {
                <nz-tag
                  [nzMode]="t.closable ? 'closeable' : 'default'"
                  [nzColor]="t.id === activeTabId ? 'blue' : undefined"
                  (click)="activateTab(t)"
                  (nzOnClose)="closeTabAndNavigate(t.id)"
                >
                  {{ t.title }}
                </nz-tag>
              }
              <button nz-button nzType="link" nzSize="small" (click)="closeOthers()">关闭其他</button>
              <button nz-button nzType="link" nzSize="small" (click)="closeAll()">关闭全部</button>
            </div>
          }
          <router-outlet />
        </nz-content>
      </nz-layout>
    </nz-layout>

    <app-menu-search #menuSearch [menus]="userService.menus()" (selected)="navigateTo($event)"></app-menu-search>
    <app-ai-assistant></app-ai-assistant>

  `,
  styles: [
    `
      .brand {
        height: 48px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        color: #fff;
        font-weight: 600;
        font-size: 15px;
        padding: 0 12px;
        white-space: nowrap;
        overflow: hidden;
      }
      .brand > span {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .brand-logo {
        width: 24px;
        height: 24px;
        object-fit: contain;
      }
      .menu-search {
        padding: 4px 12px 8px;
      }
      .app-header {
        background: var(--cube-panel-bg);
        padding: 0 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .header-left,
      .header-right {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .header-action {
        display: flex;
        align-items: center;
        gap: 4px;
        color: var(--cube-text);
      }
      .action-text {
        font-size: 13px;
      }
      .user-trigger {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        color: var(--cube-text);
      }
      .user-name {
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .menu-caption {
        cursor: default;
        color: var(--cube-text-secondary);
        font-size: 12px;
      }
      .layout-content {
        padding: 16px;
      }
      .tab-strip {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
      }
      @media (max-width: 767px) {
        .layout-content {
          padding: 8px;
        }
        .action-text,
        .user-name {
          display: none;
        }
      }
    `,
  ],
})
export class LayoutComponent implements OnInit, OnDestroy {
  @ViewChild('menuSearch') menuSearch?: MenuSearchComponent;

  isNarrow = false;
  mobileOpen = false;
  menuKeyword = '';

  tabs: TabItem[] = [];
  activeTabId = '';
  breadcrumb: { id: number; title: string }[] = [];

  private autoCollapsed = false;
  private routeSub?: Subscription;
  private unauthorizedHandler = () => this.redirectToLogin();

  constructor(
    public appService: AppService,
    public userService: UserService,
    private router: Router,
  ) {}

  get avatarText(): string {
    return (this.userService.displayName() || 'U').charAt(0).toUpperCase();
  }

  get menuSearchEnabled(): boolean {
    return this.appService.siteConfig()?.features?.menuSearch !== false;
  }

  get languageOptions() {
    return this.appService.siteConfig()?.language?.options ?? [];
  }

  get languageLabel(): string {
    const current = this.appService.language() || this.appService.siteConfig()?.language?.current || '';
    const hit = this.languageOptions.find((item) => item.name === current);
    return hit?.nativeName || current || '语言';
  }

  /** 后端菜单图标名（NG-ZORRO / FontAwesome）映射到已注册图标 */
  menuIcon(icon?: string | null): string {
    const name = (icon ?? '').trim().toLowerCase();
    const map: Record<string, string> = {
      user: 'user', users: 'team', userfilled: 'user', avatar: 'user',
      menu: 'menu', timer: 'clock-circle', clock: 'clock-circle',
      setting: 'setting', settings: 'setting', tools: 'tool', tool: 'tool',
      databoard: 'dashboard', monitor: 'dashboard', odometer: 'dashboard', dashboard: 'dashboard',
      homefilled: 'home', home: 'home', star: 'star', circleplus: 'plus',
      operation: 'setting', document: 'file', files: 'folder', file: 'file',
      appstore: 'appstore', globe: 'global', lock: 'lock', safetycertificate: 'safety-certificate',
      'fa-user': 'user', 'fa-users': 'team', 'fa-cog': 'setting', 'fa-cogs': 'setting',
      'fa-gear': 'setting', 'fa-gears': 'setting', 'fa-table': 'menu', 'fa-list': 'menu',
      'fa-file': 'file', 'fa-folder': 'folder', 'fa-chart': 'dashboard',
      'fa-bar-chart': 'dashboard', 'fa-line-chart': 'dashboard', 'fa-calendar': 'clock-circle',
      'fa-clock': 'clock-circle', 'fa-book': 'file', 'fa-shield': 'safety-certificate',
      'fa-lock': 'lock', 'fa-globe': 'global', 'fa-sitemap': 'menu', 'fa-database': 'setting',
      'fa-envelope': 'file', 'fa-bell': 'bulb', 'fa-cube': 'appstore', 'fa-apps': 'appstore',
    };
    return map[name] || 'appstore';
  }

  get tenants(): TenantItem[] {
    const user = this.userService.user();
    if (!user?.enableTenant || !user.tenants?.length) return [];
    return user.tenants;
  }

  /** 侧边栏菜单：按关键字过滤（保留祖先） */
  get displayMenus(): MenuItem[] {
    return this.filterMenus(this.userService.menus(), this.menuKeyword);
  }

  ngOnInit() {
    this.tabs = this.loadTabs();
    this.syncTab();
    this.routeSub = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.syncTab();
    });
    void this.appService.fetchSiteConfig();
    if (!this.userService.isLoggedIn()) {
      this.userService.fetchUserInfo().then(() => {
        if (this.userService.isLoggedIn()) void this.userService.fetchMenus();
        else this.redirectToLogin();
      }).catch(() => this.redirectToLogin());
    }
    this.syncResponsive();
    window.addEventListener('cube:unauthorized', this.unauthorizedHandler);
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    window.removeEventListener('cube:unauthorized', this.unauthorizedHandler);
  }

  @HostListener('window:resize')
  syncResponsive() {
    const narrow = shouldAutoCollapseSidebar(window.innerWidth);
    this.isNarrow = narrow;
    if (narrow) {
      if (!this.appService.collapsed()) {
        this.appService.toggleCollapsed();
        this.autoCollapsed = true;
      }
    } else {
      this.mobileOpen = false;
      if (this.autoCollapsed) {
        if (this.appService.collapsed()) this.appService.toggleCollapsed();
        this.autoCollapsed = false;
      }
    }
  }

  @HostListener('document:keydown', ['$event'])
  handleGlobalKeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearch();
    }
  }

  openSearch() {
    if (this.menuSearchEnabled) this.menuSearch?.open();
  }

  syncTab() {
    const url = this.router.url.split('#')[0];
    const path = url.split('?')[0];
    if (!path) return;
    const tab = createTab(path, url, this.resolveTitle(path));
    // 菜单尚未加载时标题会退化为路径，优先沿用已恢复标签页的标题
    const existing = this.tabs.find((item) => item.id === tab.id && item.title && item.title !== item.path);
    if (existing && tab.title === path) tab.title = existing.title;
    this.tabs = openTab(this.tabs, tab);
    this.activeTabId = tab.id;
    this.breadcrumb = findMenuChain(this.userService.menus(), path).map((node) => ({ id: node.id, title: node.title }));
    this.saveTabs();
  }

  private resolveTitle(path: string): string {
    if (path === '/home') return '首页';
    if (path === '/profile') return '个人资料';
    if (path === '/profile/security') return '安全设置';
    const chain = findMenuChain(this.userService.menus(), path);
    return chain.length ? chain[chain.length - 1].title : path;
  }

  activateTab(tab: TabItem) {
    if (tab.id === this.activeTabId) return;
    void this.router.navigateByUrl(tab.fullPath);
  }

  closeTabAndNavigate(id: string) {
    const result = closeTab(this.tabs, id, this.activeTabId);
    this.tabs = result.tabs;
    this.saveTabs();
    if (result.nextActiveId) {
      this.activeTabId = result.nextActiveId;
      const next = result.tabs.find((t) => t.id === result.nextActiveId);
      if (next) void this.router.navigateByUrl(next.fullPath);
    }
  }

  closeOthers() {
    this.tabs = closeOtherTabs(this.tabs, this.activeTabId);
    this.saveTabs();
  }

  closeAll() {
    this.tabs = closeAllTabs(this.tabs);
    this.saveTabs();
    const home = this.tabs[0];
    if (home) {
      this.activeTabId = home.id;
      void this.router.navigateByUrl(home.fullPath);
    }
  }

  navigateTo(url?: string) {
    this.mobileOpen = false;
    this.menuKeyword = '';
    if (url) {
      if (/^https?:/i.test(url)) window.open(url, '_blank');
      else void this.router.navigateByUrl(url);
    }
  }

  go(path: string) {
    void this.router.navigateByUrl(path);
  }

  changeLanguage(language: string) {
    this.appService.setLanguage(language);
  }

  async switchTenant(tenantId: number) {
    await this.userService.switchTenant(tenantId);
  }

  async handleLogout() {
    await this.userService.logout();
    this.tabs = [];
    this.saveTabs();
    await this.router.navigate(['/login']);
  }

  /** 标签页跨刷新恢复（按浏览器本地存储） */
  private loadTabs(): TabItem[] {
    try {
      const raw = localStorage.getItem(TABS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as TabItem[];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item.id === 'string' && typeof item.path === 'string' && typeof item.fullPath === 'string')
        .map((item) => ({
          id: item.id,
          path: item.path,
          fullPath: item.fullPath,
          title: item.title || item.path,
          closable: item.closable !== false,
        }));
    } catch {
      return [];
    }
  }

  private saveTabs(): void {
    try {
      localStorage.setItem(TABS_KEY, JSON.stringify(this.tabs));
    } catch {
      /* 隐私模式忽略 */
    }
  }

  private redirectToLogin() {
    const current = this.router.url;
    if (current.startsWith('/login')) return;
    void this.router.navigate(['/login'], { queryParams: { redirect: current } });
  }

  private filterMenus(menus: MenuItem[], keyword: string): MenuItem[] {
    const text = (keyword ?? '').trim().toLowerCase();
    if (!text) return menus ?? [];
    const walk = (items: MenuItem[]): MenuItem[] => {
      const result: MenuItem[] = [];
      for (const item of items) {
        const hit = `${item.name ?? ''} ${item.displayName ?? ''} ${item.pinYin ?? ''} ${item.initials ?? ''}`
          .toLowerCase()
          .includes(text);
        const children = item.children?.length ? walk(item.children) : [];
        if (hit || children.length) {
          result.push({ ...item, children: (children.length ? children : hit ? item.children : []) as MenuItem[] });
        }
      }
      return result;
    };
    return walk(menus ?? []);
  }
}
