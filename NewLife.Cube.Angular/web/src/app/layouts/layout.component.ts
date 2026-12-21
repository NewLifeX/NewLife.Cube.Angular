import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, effect } from '@angular/core';

import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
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
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzAvatarModule } from 'ng-zorro-antd/avatar';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { FormsModule } from '@angular/forms';
import { AppService, type LayoutMode } from '../services/app.service';
import { UserService } from '../services/user.service';
import { NotifyService } from '../services/notify.service';
import { MenuSearchComponent } from '../components/menu-search.component';
import { AiAssistantComponent } from '../components/ai-assistant.component';
import { NotifyBellComponent } from '../components/notify-bell.component';
import { MenuItemsComponent } from '../components/menu-items.component';
import { UserNavComponent } from '../components/user-nav.component';
import { findMenuChain } from '../utils/menu-search';
import { filterVisibleMenus, isExternalMenuUrl } from '../utils/menu-icon';
import { LANGUAGES } from '../utils/i18n';
import { resolveError } from '../utils/http';
import { tenantErrorMessage } from '../utils/tenant';
import { TranslatePipe } from '../utils/translate.pipe';
import { clampTabMenuPosition, getTabMenuState, type TabMenuAction, type TabMenuState } from '../utils/tab-menu';

const TABS_KEY = 'cube.angular.tabs';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    FormsModule,
    NzLayoutModule,
    NzMenuModule,
    NzBreadCrumbModule,
    NzButtonModule,
    NzDropdownModule,
    NzAvatarModule,
    NzSwitchModule,
    NzIconModule,
    NzDrawerModule,
    NzTagModule,
    NzInputModule,
    NzTooltipModule,
    NzDividerModule,
    NzAlertModule,
    MenuSearchComponent,
    NotifyBellComponent,
    MenuItemsComponent,
    UserNavComponent,
    AiAssistantComponent,
    TranslatePipe,
  ],
  template: `
    <nz-layout style="min-height: 100vh">
      @if (layoutMode === 'side' && !isNarrow) {
        <nz-sider nzCollapsible [nzCollapsed]="appService.collapsed()" [nzTrigger]="null" [nzWidth]="220" [nzCollapsedWidth]="48">
          <div class="brand">
            @if (appService.siteConfig()?.logo) {
              <img [src]="appService.siteConfig()!.logo" alt="" class="brand-logo" />
            }
            @if (!appService.collapsed()) {
              <span>{{ appService.siteConfig()?.name || appService.t('app.name') }}</span>
            }
          </div>
          @if (menuSearchEnabled && !appService.collapsed()) {
            <div class="menu-search">
              <input nz-input nzSize="small" [(ngModel)]="menuKeyword" [placeholder]="appService.t('menu.search') + ('menu.shortcutSuffix' | t)" (click)="openSearch()" readonly />
            </div>
          }
          <ul nz-menu nzTheme="dark" nzMode="inline">
            <app-menu-items [menus]="displayMenus" [openIds]="openIds" (openChange)="setOpen($event.id, $event.open)" (itemClick)="onMenuClick()" />
          </ul>
        </nz-sider>
      }

      @if (layoutMode === 'mix' && !isNarrow) {
        <nz-sider [nzWidth]="220" nzTheme="dark">
          <div class="brand">
            @if (appService.siteConfig()?.logo) {
              <img [src]="appService.siteConfig()!.logo" alt="" class="brand-logo" />
            }
            <span>{{ appService.siteConfig()?.name || appService.t('app.name') }}</span>
          </div>
          <ul nz-menu nzTheme="dark" nzMode="inline">
            <app-menu-items [menus]="mixMenus" [openIds]="openIds" (openChange)="setOpen($event.id, $event.open)" (itemClick)="onMenuClick()" />
          </ul>
        </nz-sider>
      }

      <nz-drawer [nzVisible]="mobileOpen" nzPlacement="left" [nzWidth]="260" [nzTitle]="appService.siteConfig()?.name || appService.t('app.name')" (nzOnClose)="mobileOpen = false">
        <ng-container *nzDrawerContent>
          @if (menuSearchEnabled) {
            <div class="menu-search">
              <input nz-input nzSize="small" [(ngModel)]="menuKeyword" [placeholder]="appService.t('menu.searchPlaceholder')" />
            </div>
          }
          <ul nz-menu nzMode="inline">
            <app-menu-items [menus]="displayMenus" [openIds]="openIds" (openChange)="setOpen($event.id, $event.open)" (itemClick)="onMenuClick()" />
          </ul>
        </ng-container>
      </nz-drawer>

      <nz-layout>
        <nz-header class="app-header">
          <div class="header-left">
            @if (!isNarrow && layoutMode === 'side') {
              <button nz-button nzType="text" [attr.aria-label]="appService.t('layout.title')" (click)="appService.toggleCollapsed()">
                <span nz-icon [nzType]="!appService.collapsed() ? 'menu-fold' : 'menu-unfold'"></span>
              </button>
            }
            @if (isNarrow) {
              <button nz-button nzType="text" [aria-label]="'permission.menu' | t" (click)="mobileOpen = true">
                <span nz-icon nzType="menu-unfold"></span>
              </button>
            }
            @if (layoutMode !== 'side' && !isNarrow) {
              <ul nz-menu nzMode="horizontal" class="top-menu">
                <app-menu-items [menus]="rootMenus" [openIds]="openIds" (openChange)="setOpen($event.id, $event.open)" (itemClick)="onMenuClick()" />
              </ul>
            }
            @if (layoutMode === 'side' || isNarrow) {
              <nz-breadcrumb>
                <nz-breadcrumb-item><a routerLink="/home">{{ appService.t('nav.home') }}</a></nz-breadcrumb-item>
                @for (node of breadcrumb; track node.id) {
                  <nz-breadcrumb-item>{{ node.title }}</nz-breadcrumb-item>
                }
              </nz-breadcrumb>
            }
          </div>

          <div class="header-right">
            @if (menuSearchEnabled) {
              <button nz-button nzType="text" [nz-tooltip]="appService.t('menu.search') + ('menu.shortcutSuffix' | t)" (click)="openSearch()">
                <span nz-icon nzType="search"></span>
              </button>
            }

            <app-notify-bell></app-notify-bell>

            @if (tenantOptions.length) {
              <a nz-dropdown [nzDropdownMenu]="tenantMenu" nzTrigger="click" class="header-action" data-testid="tenant-switch" [nz-tooltip]="appService.t('tenant.switch')">
                <span nz-icon nzType="shop"></span>
                <span class="action-text">{{ currentTenantLabel }}</span>
              </a>
              <nz-dropdown-menu #tenantMenu="nzDropdownMenu">
                <ul nz-menu>
                  <li nz-menu-item nzDisabled class="menu-caption">{{ 'tenant.currentColon' | t }}{{ currentTenantLabel }}</li>
                  @for (tenant of tenantOptions; track tenant.id) {
                    <li nz-menu-item [nzSelected]="userService.user()?.tenantId === tenant.id" [attr.data-testid]="'tenant-option-' + tenant.id" (click)="switchTenant(tenant.id)">
                      {{ tenant.name || tenant.code || tenant.id }}
                    </li>
                  }
                  @if (userService.user()?.isSystemAdmin) {
                    <li nz-menu-divider></li>
                    <li nz-menu-item data-testid="tenant-admin-option" (click)="switchTenant(0)">{{ appService.t('tenant.admin') }}</li>
                  }
                </ul>
              </nz-dropdown-menu>
            }

            @if (languageOptions.length && !languageLocked) {
              <a nz-dropdown [nzDropdownMenu]="languageMenu" nzTrigger="click" class="header-action" data-testid="language-switch" [attr.title]="appService.t('language.title')" [nz-tooltip]="appService.t('language.title')">
                <span nz-icon nzType="global"></span>
                <span class="action-text">{{ languageLabel }}</span>
              </a>
              <nz-dropdown-menu #languageMenu="nzDropdownMenu">
                <ul nz-menu>
                  <li nz-menu-item [nzSelected]="!savedLanguage" (click)="changeLanguage('')">{{ appService.t('language.system') }}</li>
                  @for (lang of languageOptions; track lang.code) {
                    <li nz-menu-item [nzSelected]="appService.language() === lang.code" (click)="changeLanguage(lang.code)">
                      {{ lang.nativeName || lang.englishName || lang.code }}
                    </li>
                  }
                </ul>
              </nz-dropdown-menu>
            }

            <button nz-button nzType="text" data-testid="theme-switch" [attr.title]="appService.darkMode() ? appService.t('theme.light') : appService.t('theme.dark')" [nz-tooltip]="appService.darkMode() ? appService.t('theme.light') : appService.t('theme.dark')" (click)="appService.toggleDarkMode()">
              <span nz-icon [nzType]="appService.darkMode() ? 'bulb' : 'skin'"></span>
            </button>

            <a nz-dropdown [nzDropdownMenu]="appearanceMenu" nzTrigger="click" class="header-action" [nz-tooltip]="appService.t('layout.title')">
              <span nz-icon nzType="appstore"></span>
            </a>
            <nz-dropdown-menu #appearanceMenu="nzDropdownMenu">
              <ul nz-menu>
                <li nz-menu-item nzDisabled class="menu-caption">{{ appService.t('layout.title') }}</li>
                <li nz-menu-item [nzSelected]="layoutMode === 'side'" (click)="setLayout('side')">{{ appService.t('layout.side') }}</li>
                <li nz-menu-item [nzSelected]="layoutMode === 'top'" (click)="setLayout('top')">{{ appService.t('layout.top') }}</li>
                <li nz-menu-item [nzSelected]="layoutMode === 'mix'" (click)="setLayout('mix')">{{ appService.t('layout.mix') }}</li>
                <li nz-menu-divider></li>
                <li nz-menu-item (click)="appService.toggleDarkMode()">
                  {{ appService.darkMode() ? appService.t('theme.light') : appService.t('theme.dark') }}
                </li>
              </ul>
            </nz-dropdown-menu>

            <a nz-dropdown [nzDropdownMenu]="userMenu" nzTrigger="click" class="user-trigger">
              <nz-avatar [nzSrc]="userService.user()?.avatar || undefined" [nzText]="avatarText" nzSize="small"></nz-avatar>
              <span class="user-name">{{ userService.displayName() }}</span>
            </a>
            <nz-dropdown-menu #userMenu="nzDropdownMenu">
              <ul nz-menu>
                <li nz-menu-item nzDisabled class="menu-caption">
                  {{ userService.user()?.roleName || appService.t('nav.profile') }}
                </li>
                <li nz-menu-item (click)="go('/home')"><span nz-icon nzType="dashboard"></span>{{ appService.t('nav.workbench') }}</li>
                @if (userService.user()?.enableTenant) {
                  <li nz-menu-item (click)="go('/profile/tenants')"><span nz-icon nzType="shop"></span>{{ appService.t('tenant.myTenants') }}</li>
                }
                <li nz-menu-item (click)="go('/profile')"><span nz-icon nzType="user"></span>{{ appService.t('nav.profile') }}</li>
                <li nz-menu-item (click)="go('/profile/security')"><span nz-icon nzType="lock"></span>{{ appService.t('nav.security') }}</li>
                <li nz-menu-item (click)="go('/notify')"><span nz-icon nzType="bell"></span>{{ appService.t('nav.notify') }}</li>
                @if (userService.user()?.isSystemAdmin) {
                  <li nz-menu-item (click)="go('/admin/settings/core')"><span nz-icon nzType="setting"></span>{{ appService.t('admin.settings') }}</li>
                  <li nz-menu-item (click)="go('/admin/tools')"><span nz-icon nzType="tool"></span>{{ appService.t('admin.tools') }}</li>
                }
                <li nz-menu-divider></li>
                <li nz-menu-item (click)="handleLogout()"><span nz-icon nzType="logout"></span>{{ appService.t('nav.logout') }}</li>
              </ul>
            </nz-dropdown-menu>
          </div>
        </nz-header>

        <nz-content class="layout-content">
          @if (bootError) {
            <nz-alert nzType="error" [nzMessage]="bootError" nzShowIcon class="section-gap">
              <button nz-button nzSize="small" type="button" (click)="bootstrap()">{{ 'common.retry' | t }}</button>
            </nz-alert>
          }
          @if (tabs.length > 1) {
            <div class="tab-strip">
              @for (t of tabs; track t.id) {
                <nz-tag
                  role="tab"
                  tabindex="0"
                  aria-haspopup="menu"
                  [attr.data-tab-id]="t.id"
                  [attr.aria-selected]="t.id === activeTabId"
                  [nzMode]="t.closable ? 'closeable' : 'default'"
                  [nzColor]="t.id === activeTabId ? 'blue' : undefined"
                  (click)="activateTab(t)"
                  (nzOnClose)="closeTabAndNavigate(t.id)"
                  (contextmenu)="openTabMenu($event, t)"
                  (keydown)="onTabKeydown($event, t)"
                >
                  {{ t.title }}
                </nz-tag>
              }
              <button nz-button nzType="text" nzSize="small" [nz-tooltip]="appService.t('tabs.refresh')" (click)="reloadTab()">
                <span nz-icon nzType="reload"></span>
              </button>
              @if (tabs.length > 2) {
                <button nz-button nzType="link" nzSize="small" (click)="closeOthers()">{{ appService.t('tabs.closeOthers') }}</button>
                <button nz-button nzType="link" nzSize="small" (click)="closeAll()">{{ appService.t('tabs.closeAll') }}</button>
              }
            </div>
            @if (tabMenuVisible && tabMenuTarget) {
              <div
                #tabContextMenu
                class="tab-context-menu"
                role="menu"
                data-testid="tab-context-menu"
                [style.left.px]="tabMenuLeft"
                [style.top.px]="tabMenuTop"
                (contextmenu)="$event.preventDefault()"
              >
                <button
                  type="button"
                  role="menuitem"
                  class="tab-context-item"
                  data-action="refresh"
                  [disabled]="!tabMenuState.refresh"
                  (click)="runTabMenu('refresh')"
                >
                  <span nz-icon nzType="reload" class="tab-context-icon" aria-hidden="true"></span>
                  {{ appService.t('tabs.refresh') }}
                </button>
                <div class="tab-context-separator" role="separator"></div>
                <button
                  type="button"
                  role="menuitem"
                  class="tab-context-item"
                  data-action="close"
                  [disabled]="!tabMenuState.close"
                  (click)="runTabMenu('close')"
                >
                  <span nz-icon nzType="close" class="tab-context-icon" aria-hidden="true"></span>
                  {{ appService.t('tabs.close') }}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="tab-context-item"
                  data-action="close-others"
                  [disabled]="!tabMenuState.closeOthers"
                  (click)="runTabMenu('closeOthers')"
                >
                  <span nz-icon nzType="minus-circle" class="tab-context-icon" aria-hidden="true"></span>
                  {{ appService.t('tabs.closeOthers') }}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="tab-context-item"
                  data-action="close-all"
                  [disabled]="!tabMenuState.closeAll"
                  (click)="runTabMenu('closeAll')"
                >
                  <span nz-icon nzType="close-circle" class="tab-context-icon" aria-hidden="true"></span>
                  {{ appService.t('tabs.closeAll') }}
                </button>
              </div>
            }
          }
          <app-user-nav></app-user-nav>
          <router-outlet />
        </nz-content>
      </nz-layout>
    </nz-layout>

    <app-menu-search #menuSearch [menus]="userService.menus()" (selected)="navigateTo($event)"></app-menu-search>
    <app-ai-assistant></app-ai-assistant>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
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
        background: var(--bg-header);
        padding: 0 16px;
        height: var(--header-h);
        line-height: var(--header-h);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        border-bottom: 1px solid var(--border);
      }
      .header-left,
      .header-right {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .header-left {
        flex: 1;
        overflow: hidden;
      }
      .top-menu {
        border-bottom: none;
        line-height: var(--header-h);
        flex: 1;
        min-width: 0;
      }
      .header-action {
        display: flex;
        align-items: center;
        gap: 4px;
        color: var(--text-1);
      }
      .action-text {
        font-size: 13px;
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .user-trigger {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        color: var(--text-1);
      }
      .user-name {
        max-width: 120px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .menu-caption {
        cursor: default;
        color: var(--text-3);
        font-size: 12px;
      }
      .layout-content {
        padding: var(--sp-4);
      }
      .tab-strip {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
      }
      .tab-context-menu {
        position: fixed;
        z-index: 1100;
        min-width: 168px;
        padding: 4px;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        background: var(--bg-elevated);
        box-shadow: var(--shadow-pop);
      }
      .tab-context-item {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        padding: 7px 12px;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--text-1);
        font: inherit;
        text-align: start;
        white-space: nowrap;
        cursor: pointer;
      }
      .tab-context-icon {
        flex: none;
        color: currentColor;
        font-size: 14px;
      }
      .tab-context-item:hover:not(:disabled),
      .tab-context-item:focus-visible {
        background: var(--bg-fill);
        outline: none;
      }
      .tab-context-item:disabled {
        color: var(--text-4);
        cursor: not-allowed;
      }
      .tab-context-separator {
        height: 1px;
        margin: 4px 0;
        background: var(--border);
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
  @ViewChild('tabContextMenu') tabContextMenu?: ElementRef<HTMLElement>;

  isNarrow = false;
  mobileOpen = false;
  menuKeyword = '';

  tabs: TabItem[] = [];
  activeTabId = '';
  breadcrumb: { id: number; title: string }[] = [];
  openIds = new Set<number>();
  savedLanguage = '';
  bootError = '';
  tabMenuVisible = false;
  tabMenuTargetId = '';
  tabMenuLeft = 0;
  tabMenuTop = 0;
  private tabMenuAnchorX = 0;
  private tabMenuAnchorY = 0;
  private lastHttpToast = 0;
  private lastHttpStatus = 0;

  private autoCollapsed = false;
  private routeSub?: Subscription;
  private unauthorizedHandler = () => this.redirectToLogin();
  private httpErrorHandler = (event: Event) => this.onHttpError(event);
  private tabMenuMouseDownHandler = (event: MouseEvent) => {
    if (!this.tabMenuVisible) return;
    const target = event.target as Element | null;
    if (!target?.closest?.('.tab-context-menu')) this.closeTabMenu();
  };
  private tabMenuDismissHandler = () => {
    if (this.tabMenuVisible) this.closeTabMenu();
  };

  constructor(
    public appService: AppService,
    public userService: UserService,
    private notify: NotifyService,
    private router: Router,
    private message: NzMessageService,
  ) {
    // 菜单异步加载（含切换语言后重新拉取）时补齐面包屑与标签页标题
    effect(() => {
      const menus = this.userService.menus();
      if (!menus.length) return;
      const path = this.router.url.split('?')[0].split('#')[0];
      if (path) this.refreshMenuTitles(path);
    });
  }

  get avatarText(): string {
    return (this.userService.displayName() || 'U').charAt(0).toUpperCase();
  }

  /** 当前页签右键菜单的可用动作 */
  get tabMenuState(): TabMenuState {
    return getTabMenuState(this.tabs, this.tabMenuTargetId);
  }

  /** 当前页签右键菜单目标 */
  get tabMenuTarget(): TabItem | undefined {
    return this.tabs.find((item) => item.id === this.tabMenuTargetId);
  }

  get menuSearchEnabled(): boolean {
    return this.appService.siteConfig()?.features?.menuSearch !== false;
  }

  get languageLocked(): boolean {
    return this.appService.siteConfig()?.language?.locked === true;
  }

  get languageOptions() {
    const list = this.appService.siteConfig()?.language?.options ?? [];
    return list.length ? list.map((item) => ({ code: item.name, nativeName: item.nativeName || item.name, englishName: item.englishName || item.name })) : LANGUAGES.map((item) => ({ code: item.code, nativeName: item.nativeName, englishName: item.englishName }));
  }

  get languageLabel(): string {
    const current = this.appService.language();
    const hit = this.languageOptions.find((item) => item.code === current);
    return hit?.nativeName || current || this.appService.t('language.title');
  }

  get layoutMode(): LayoutMode {
    return this.appService.layout();
  }

  get tenantOptions(): TenantItem[] {
    const user = this.userService.user();
    if (!user?.enableTenant) return [];
    const list = user.tenants?.length ? [...user.tenants] : [];
    if (user.isSystemAdmin && !list.some((item) => item.id === 0)) list.unshift({ id: 0, name: this.appService.t('tenant.admin') });
    return list;
  }

  get currentTenantLabel(): string {
    const user = this.userService.user();
    if (!user?.enableTenant) return '';
    return user.tenantName || user.tenantCode || (user.tenantId ? `#${user.tenantId}` : this.appService.t('tenant.admin'));
  }

  /** 侧边栏菜单：按关键字过滤（保留祖先） */
  get displayMenus(): MenuItem[] {
    return this.filterMenus(this.rootMenus, this.menuKeyword);
  }

  get rootMenus(): MenuItem[] {
    // `~` 前缀为快捷入口菜单：不进侧栏/顶栏，只在菜单搜索的快捷入口出现
    return filterVisibleMenus(this.userService.menus()).filter(
      (item) => !(item.name ?? '').startsWith('~') && !(item.url ?? '').startsWith('~'),
    );
  }

  /** 混合布局：当前根菜单的子菜单 */
  get mixMenus(): MenuItem[] {
    const url = this.router.url.split('?')[0];
    const root = this.rootMenus.find((item) => findMenuChain([item], url).length > 0) ?? this.rootMenus[0];
    return root ? (root.children?.length ? filterVisibleMenus(root.children) : [root]) : [];
  }

  ngOnInit() {
    // 单点登录可能回跳到任意页面（令牌在片段中），统一转到登录页消费回跳参数；
    // 实体页查询串里的 token 是列表分享凭据，不能被当成登录回跳。
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      const hashToken = /(?:^|[#&])(token|access_token|oauth_token)=/i.test(hash);
      const queryOAuth = /[?&](access_token|oauth_token)=/i.test(search);
      const rootQueryToken = /[?&]token=/i.test(search) && /^\/(login|home)?\/?$/.test(window.location.pathname);
      if (hashToken || queryOAuth || rootQueryToken) {
        void this.router.navigateByUrl('/login' + search + hash);
        return;
      }
    }
    this.savedLanguage = this.readSavedLanguage();
    this.tabs = this.loadTabs();
    this.syncTab();
    this.routeSub = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.syncTab();
    });
    void this.appService.fetchSiteConfig();
    this.bootstrap();
    this.syncResponsive();
    window.addEventListener('cube:unauthorized', this.unauthorizedHandler);
    window.addEventListener('cube:http-error', this.httpErrorHandler);
    document.addEventListener('mousedown', this.tabMenuMouseDownHandler, true);
    window.addEventListener('scroll', this.tabMenuDismissHandler, true);
    window.addEventListener('resize', this.tabMenuDismissHandler);
    window.addEventListener('blur', this.tabMenuDismissHandler);
  }

  /** 初始化用户与菜单；只有 401 才跳登录，网络/5xx 显示可重试提示而不是无限跳转 */
  bootstrap() {
    this.bootError = '';
    if (this.userService.isLoggedIn()) {
      this.startRealtime();
      void this.appService.fetchSkinSetting();
      return;
    }
    this.userService.fetchUserInfo().then(() => {
      if (this.userService.isLoggedIn()) {
        void this.userService.fetchMenus();
        void this.appService.fetchSkinSetting();
        this.startRealtime();
      } else this.redirectToLogin();
    }).catch((error) => {
      const resolved = resolveError(error);
      if (resolved.kind === 'unauthorized') this.redirectToLogin();
      else this.bootError = resolved.message || this.appService.t('layout.bootFailed');
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    window.removeEventListener('cube:unauthorized', this.unauthorizedHandler);
    window.removeEventListener('cube:http-error', this.httpErrorHandler);
    document.removeEventListener('mousedown', this.tabMenuMouseDownHandler, true);
    window.removeEventListener('scroll', this.tabMenuDismissHandler, true);
    window.removeEventListener('resize', this.tabMenuDismissHandler);
    window.removeEventListener('blur', this.tabMenuDismissHandler);
  }

  /** 403/429/网络错误统一提示（401 由 unauthorized 事件跳登录） */
  private onHttpError(event: Event) {
    const detail = (event as CustomEvent).detail as
      | { status?: number; isNetwork?: boolean; message?: string; description?: string; data?: { retryAfter?: number } }
      | undefined;
    if (!detail) return;
    if (detail.isNetwork) {
      this.message.error(this.appService.t('error.offline'));
      return;
    }
    const status = Number(detail.status ?? 0);
    // 同一状态 3 秒内只提示一次，避免并发请求刷屏
    const now = Date.now();
    if (status === this.lastHttpStatus && now - this.lastHttpToast < 3000) return;
    this.lastHttpStatus = status;
    this.lastHttpToast = now;
    if (status === 403) this.message.error(this.appService.t('error.403'));
    else if (status === 429) {
      const retry = Number(detail.data?.retryAfter ?? 0);
      this.message.warning(retry > 0 ? this.appService.t('error.retryAfter', retry) : this.appService.t('error.429'));
    } else if (status >= 500) this.message.error(this.appService.t('error.500'));
  }

  /** 全局实时通知：铃铛与消息中心共用一条 SSE */
  private startRealtime() {
    void this.notify.startStream({
      onNotification: () => undefined,
      onCount: () => undefined,
    });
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
    if (this.tabMenuVisible && event.key === 'Escape') {
      event.preventDefault();
      this.closeTabMenu();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.openSearch();
    }
  }

  openSearch() {
    if (this.menuSearchEnabled) this.menuSearch?.open();
  }

  onMenuClick() {
    this.mobileOpen = false;
  }

  setLayout(mode: LayoutMode) {
    this.appService.setLayout(mode);
  }

  setOpen(id: number, open: boolean) {
    if (open) this.openIds.add(id);
    else this.openIds.delete(id);
    this.openIds = new Set(this.openIds);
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
    this.refreshMenuTitles(path);
    this.saveTabs();
  }

  /** 用菜单树补齐面包屑、展开项与标签页标题（菜单异步加载或切换语言后重新调用） */
  private refreshMenuTitles(path: string) {
    const chain = findMenuChain(this.userService.menus(), path);
    this.breadcrumb = chain.map((node) => ({ id: node.id, title: node.title }));
    for (const node of chain) this.openIds.add(node.id);
    this.openIds = new Set(this.openIds);
    if (!this.userService.menus().length) return;
    let changed = false;
    const tabs = this.tabs.map((item) => {
      const title = this.resolveTitle(item.id);
      if (!title || title === item.title) return item;
      changed = true;
      return { ...item, title };
    });
    if (changed) {
      this.tabs = tabs;
      this.saveTabs();
    }
  }

  private resolveTitle(path: string): string {
    const fixed: Record<string, string> = {
      '/home': this.appService.t('nav.home'),
      '/profile': this.appService.t('nav.profile'),
      '/profile/security': this.appService.t('nav.security'),
      '/profile/tenants': this.appService.t('tenant.myTenants'),
      '/notify': this.appService.t('nav.notify'),
      '/admin/settings/core': this.appService.t('admin.settings'),
      '/admin/files': this.appService.t('admin.files'),
      '/Admin/File': this.appService.t('admin.files'),
      '/admin/tools': this.appService.t('admin.tools'),
      '/Admin/Db': this.appService.t('db.title'),
      '/Admin/NotificationSend': this.appService.t('notificationSend.title'),
      '/Admin/Lov': this.appService.t('lovAdmin.title'),
      '/admin/server': this.appService.t('server.title'),
      '/Admin/Index/Main': this.appService.t('server.title'),
    };
    if (fixed[path]) return fixed[path];
    const chain = findMenuChain(this.userService.menus(), path);
    return chain.length ? chain[chain.length - 1].title : path;
  }

  activateTab(tab: TabItem) {
    if (tab.id === this.activeTabId) return;
    void this.router.navigateByUrl(tab.fullPath);
  }

  /** 右键页签打开菜单，动作作用于被右键的页签 */
  openTabMenu(event: MouseEvent, tab: TabItem) {
    event.preventDefault();
    event.stopPropagation();
    this.openTabMenuAt(event.clientX, event.clientY, tab);
  }

  /** 键盘（Shift+F10 / 菜单键）或鼠标打开页签菜单 */
  private openTabMenuAt(x: number, y: number, tab: TabItem) {
    this.tabMenuTargetId = tab.id;
    this.tabMenuAnchorX = x;
    this.tabMenuAnchorY = y;
    this.tabMenuVisible = true;
    this.tabMenuLeft = x;
    this.tabMenuTop = y;
    setTimeout(() => this.placeTabMenu(), 0);
  }

  /** 页签上的键盘操作：菜单键打开菜单，回车/空格激活 */
  onTabKeydown(event: KeyboardEvent, tab: TabItem) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      event.stopPropagation();
      const rect = (event.currentTarget as HTMLElement | null)?.getBoundingClientRect();
      this.openTabMenuAt(rect ? rect.left + 4 : 0, rect ? rect.bottom : 0, tab);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.activateTab(tab);
    }
  }

  /** 将已渲染菜单收拢到视口内 */
  private placeTabMenu() {
    if (!this.tabMenuVisible) return;
    const el = this.tabContextMenu?.nativeElement;
    const point = clampTabMenuPosition(
      this.tabMenuAnchorX,
      this.tabMenuAnchorY,
      el?.offsetWidth || 168,
      el?.offsetHeight || 168,
      window.innerWidth,
      window.innerHeight,
    );
    this.tabMenuLeft = point.left;
    this.tabMenuTop = point.top;
  }

  /** 关闭页签右键菜单 */
  closeTabMenu() {
    this.tabMenuVisible = false;
    this.tabMenuTargetId = '';
  }

  /** 执行目标页签的右键菜单动作 */
  runTabMenu(action: TabMenuAction) {
    const target = this.tabMenuTarget;
    this.closeTabMenu();
    if (!target) return;

    if (action === 'refresh') {
      if (target.id === this.activeTabId) {
        this.reloadTab();
      } else {
        void this.router.navigateByUrl(target.fullPath).then(() => this.reloadTab());
      }
      return;
    }
    if (action === 'close') {
      this.closeTabAndNavigate(target.id);
      return;
    }
    if (action === 'closeOthers') {
      const wasActive = target.id === this.activeTabId;
      this.tabs = closeOtherTabs(this.tabs, target.id);
      this.activeTabId = target.id;
      this.saveTabs();
      if (!wasActive) void this.router.navigateByUrl(target.fullPath);
      return;
    }
    this.closeAll();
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

  /** 刷新当前标签：绕开当前路由再回来，触发组件重建 */
  reloadTab() {
    const url = this.router.url;
    const path = url.split('?')[0];
    void this.router.navigateByUrl('/home', { skipLocationChange: true }).then(() => this.router.navigateByUrl(url || path));
  }

  navigateTo(url?: string) {
    this.mobileOpen = false;
    this.menuKeyword = '';
    if (url) {
      if (isExternalMenuUrl(url)) window.open(url, '_blank', 'noopener');
      else void this.router.navigateByUrl(url);
    }
  }

  go(path: string) {
    void this.router.navigateByUrl(path);
  }

  changeLanguage(language: string) {
    this.savedLanguage = language;
    this.appService.setLanguage(language);
  }

  async switchTenant(tenantId: number) {
    try {
      await this.userService.switchTenant(tenantId);
    } catch (error) {
      console.error(error);
      this.message.error(tenantErrorMessage(error, this.appService.t('tenant.switchFailed')));
    }
  }

  async handleLogout() {
    await this.userService.logout();
    this.tabs = [];
    this.saveTabs();
    await this.router.navigate(['/login']);
  }

  /** 标签页跨刷新恢复（sessionStorage：关闭浏览器即清空） */
  private loadTabs(): TabItem[] {
    try {
      const raw = sessionStorage.getItem(TABS_KEY);
      const parsed = raw ? (JSON.parse(raw) as TabItem[]) : [];
      const list = Array.isArray(parsed)
        ? parsed
            .filter((item) => item && typeof item.id === 'string' && typeof item.path === 'string' && typeof item.fullPath === 'string')
            .map((item) => ({
              id: item.id,
              path: item.path,
              fullPath: item.fullPath,
              title: item.title || item.path,
              closable: item.closable !== false,
            }))
        : [];
      if (!list.some((item) => item.path === '/home')) {
        list.unshift({ id: '/home', path: '/home', fullPath: '/home', title: this.appService.t('nav.home'), closable: false });
      }
      return list;
    } catch {
      return [{ id: '/home', path: '/home', fullPath: '/home', title: this.appService.t('nav.home'), closable: false }];
    }
  }

  private saveTabs(): void {
    try {
      sessionStorage.setItem(TABS_KEY, JSON.stringify(this.tabs));
    } catch {
      /* 隐私模式忽略 */
    }
  }

  private readSavedLanguage(): string {
    try {
      return localStorage.getItem('cube.angular.lang') ?? '';
    } catch {
      return '';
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
