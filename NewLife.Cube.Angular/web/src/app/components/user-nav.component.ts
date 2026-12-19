import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  effect,
  signal,
} from '@angular/core';

import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { getFieldValue, type UserInfo } from '@newlifex/cube';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { ApiService } from '../services/api.service';
import { I18nService } from '../services/i18n.service';
import { UserService } from '../services/user.service';
import { buildUserNavModel, type UserNavModel } from '../utils/user-nav';
import { TranslatePipe } from '../utils/translate.pipe';

/**
 * 用户导航（UserNav）。
 *
 * 由 LayoutComponent 在 `.tab-strip` 之后、`<router-outlet />` 之前统一渲染：
 * - 本人账户页显示资料 / 账号安全 / 我的租户；
 * - 系统管理员查看指定用户时显示用户摘要与六个关联入口。
 *
 * 目标摘要只读取 `/Admin/User/{id}` 中姓名、账号与角色等最少信息；请求失败回退
 * “用户 #id”，不阻塞导航、不写 localStorage。是否允许查看由纯逻辑层控制。
 */
@Component({
  selector: 'app-user-nav',
  standalone: true,
  imports: [RouterLink, NzIconModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (model(); as nav) {
      <nav
        class="user-nav"
        [class.is-account]="nav.kind === 'account'"
        [class.is-user]="nav.kind === 'user'"
        [class.is-loading]="targetLoading()"
        [attr.aria-label]="'userNav.ariaLabel' | t"
        [attr.data-user-nav-kind]="nav.kind"
        [attr.data-target-id]="nav.targetId || null"
        data-testid="user-nav"
      >
        @if (nav.kind === 'user') {
          <div class="user-nav-context" [attr.aria-busy]="targetLoading() ? 'true' : null">
            <a
              class="user-nav-back"
              routerLink="/Admin/User"
              [attr.aria-label]="'userNav.backToUsers' | t"
              [title]="'userNav.backToUsers' | t"
              data-testid="user-nav-back"
            >
              <span nz-icon nzType="arrow-left" aria-hidden="true"></span>
            </a>
            <span class="user-nav-avatar" aria-hidden="true">{{ targetInitial() }}</span>
            <div class="user-nav-copy">
              <span class="user-nav-eyebrow">{{ 'userNav.adminContext' | t }}</span>
              @if (targetLoading()) {
                <span class="user-nav-skeleton is-name" aria-hidden="true"></span>
                <span class="user-nav-skeleton is-meta" aria-hidden="true"></span>
              } @else {
                <strong class="user-nav-name" [title]="targetTitle()" data-testid="user-nav-target-name">{{ targetTitle() }}</strong>
                @if (targetSubtitle()) {
                  <span class="user-nav-meta" [title]="targetSubtitle()">{{ targetSubtitle() }}</span>
                } @else if (!targetUser()) {
                  <span class="user-nav-meta">{{ 'userNav.summaryUnavailable' | t }}</span>
                }
              }
            </div>
            <span class="user-nav-id" [attr.aria-label]="'#' + nav.targetId">#{{ nav.targetId }}</span>
          </div>
        } @else {
          <div class="user-nav-context user-nav-account-context">
            <span class="user-nav-avatar" aria-hidden="true"><span nz-icon nzType="user"></span></span>
            <div class="user-nav-copy">
              <span class="user-nav-eyebrow">{{ 'userNav.accountEyebrow' | t }}</span>
              <strong class="user-nav-name">{{ 'userNav.accountTitle' | t }}</strong>
            </div>
          </div>
        }

        <div class="user-nav-rail" [class.is-overflow-start]="overflowStart()" [class.is-overflow-end]="overflowEnd()">
          <ul class="user-nav-scroll" #scrollContainer (scroll)="onScroll()" [attr.aria-label]="'userNav.ariaLabel' | t">
            @for (item of nav.items; track item.key) {
              <li class="user-nav-entry">
                <a
                  class="user-nav-item"
                  [class.is-active]="item.active"
                  [routerLink]="item.path"
                  [queryParams]="item.query"
                  [attr.aria-current]="item.active ? 'page' : null"
                  [attr.data-user-nav-key]="item.key"
                >
                  <span nz-icon [nzType]="item.icon" aria-hidden="true"></span>
                  <span>{{ item.labelKey | t }}</span>
                </a>
              </li>
            }
          </ul>
          <span class="user-nav-fade is-start" aria-hidden="true"></span>
          <span class="user-nav-fade is-end" aria-hidden="true"></span>
        </div>
      </nav>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .user-nav {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
        min-width: 0;
        min-height: 48px;
        margin: 0 0 var(--sp-4);
        padding: 2px 8px 2px 10px;
        border: 1px solid var(--border);
        border-radius: var(--radius);
        background: var(--bg-card);
        color: var(--text-1);
      }
      .user-nav-context {
        display: flex;
        align-items: center;
        gap: 9px;
        flex: 0 1 auto;
        min-width: 0;
        max-width: 330px;
        padding-inline-end: var(--sp-3);
        border-inline-end: 1px solid var(--border);
      }
      .user-nav-back {
        display: inline-grid;
        place-items: center;
        width: 36px;
        height: 36px;
        flex: none;
        border-radius: var(--radius);
        color: var(--text-2);
        line-height: 1;
      }
      .user-nav-back:hover {
        background: var(--bg-fill);
        color: var(--brand);
      }
      .user-nav-back:focus-visible,
      .user-nav-item:focus-visible {
        outline: 2px solid var(--brand);
        outline-offset: -2px;
      }
      .user-nav-back .anticon {
        font-size: 15px;
      }
      .user-nav-avatar {
        display: inline-grid;
        place-items: center;
        width: 32px;
        height: 32px;
        flex: none;
        border-radius: var(--radius);
        background: var(--brand-bg);
        color: var(--brand);
        font-size: 13px;
        font-weight: 600;
        line-height: 1;
      }
      .user-nav-copy {
        display: flex;
        flex-direction: column;
        gap: 0;
        flex: 0 1 auto;
        min-width: 0;
        max-width: 180px;
        line-height: 1.16;
      }
      .user-nav-eyebrow,
      .user-nav-meta {
        overflow: hidden;
        color: var(--text-3);
        font-size: 11px;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .user-nav-eyebrow {
        font-size: 10px;
        letter-spacing: 0.03em;
      }
      .user-nav-name {
        overflow: hidden;
        color: var(--text-1);
        font-size: 13px;
        font-weight: 600;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .user-nav-id {
        display: inline-flex;
        align-items: center;
        height: 22px;
        flex: none;
        padding: 0 7px;
        border-radius: 999px;
        background: var(--bg-fill);
        color: var(--text-2);
        font-family: var(--font-mono);
        font-size: 10px;
      }
      .user-nav-skeleton {
        display: block;
        border-radius: var(--radius-sm);
        background: linear-gradient(90deg, var(--bg-fill) 25%, var(--bg-fill-2) 37%, var(--bg-fill) 63%);
        background-size: 400% 100%;
        animation: user-nav-shimmer 1.4s ease infinite;
      }
      .user-nav-skeleton.is-name {
        width: 82px;
        height: 10px;
        margin: 1px 0;
      }
      .user-nav-skeleton.is-meta {
        width: 118px;
        height: 8px;
      }
      @keyframes user-nav-shimmer {
        0% { background-position: 100% 50%; }
        100% { background-position: 0 50%; }
      }
      .user-nav-rail {
        position: relative;
        flex: 1 1 260px;
        min-width: 0;
      }
      .user-nav-scroll {
        display: flex;
        align-items: center;
        flex-wrap: nowrap;
        gap: 2px;
        min-width: 0;
        margin: 0;
        padding: 1px;
        overflow-x: auto;
        overflow-y: hidden;
        list-style: none;
        scrollbar-width: thin;
        scrollbar-color: var(--border-strong) transparent;
        overscroll-behavior-inline: contain;
        scroll-snap-type: x proximity;
        scroll-padding-inline: 4px;
      }
      .user-nav-scroll::-webkit-scrollbar {
        height: 4px;
      }
      .user-nav-scroll::-webkit-scrollbar-thumb {
        border-radius: 2px;
        background: var(--border-strong);
      }
      .user-nav-scroll::-webkit-scrollbar-track {
        background: transparent;
      }
      .user-nav-entry {
        flex: none;
        scroll-snap-align: start;
      }
      .user-nav-item {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 40px;
        flex: none;
        padding: 0 11px;
        border: 1px solid transparent;
        border-radius: var(--radius);
        background: transparent;
        color: var(--text-2);
        font-size: 13px;
        font-weight: 500;
        line-height: 1;
        white-space: nowrap;
        transition: background-color 0.16s ease, color 0.16s ease;
      }
      .user-nav-item .anticon {
        font-size: 13px;
        color: var(--text-3);
      }
      .user-nav-item:hover {
        background: var(--bg-fill);
        color: var(--text-1);
      }
      .user-nav-item:hover .anticon {
        color: var(--text-2);
      }
      .user-nav-item.is-active {
        background: var(--brand-bg);
        color: var(--brand);
        font-weight: 600;
        box-shadow: inset 0 -2px 0 var(--brand);
      }
      .user-nav-item.is-active .anticon {
        color: var(--brand);
      }
      .user-nav-fade {
        position: absolute;
        top: 0;
        bottom: 2px;
        z-index: 1;
        width: 28px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.16s ease;
      }
      .user-nav-fade.is-start {
        inset-inline-start: 0;
        background: linear-gradient(to right, var(--bg-card) 38%, transparent);
      }
      .user-nav-fade.is-end {
        inset-inline-end: 0;
        background: linear-gradient(to left, var(--bg-card) 38%, transparent);
      }
      .user-nav-rail.is-overflow-start .user-nav-fade.is-start,
      .user-nav-rail.is-overflow-end .user-nav-fade.is-end {
        opacity: 1;
      }
      :host-context([dir='rtl']) .user-nav-fade.is-start {
        background: linear-gradient(to left, var(--bg-card) 38%, transparent);
      }
      :host-context([dir='rtl']) .user-nav-fade.is-end {
        background: linear-gradient(to right, var(--bg-card) 38%, transparent);
      }
      @media (max-width: 640px) {
        .user-nav.is-account .user-nav-context {
          display: none;
        }
        .user-nav.is-user {
          align-items: stretch;
          flex-wrap: wrap;
          gap: 4px;
          padding: 6px;
        }
        .user-nav.is-user .user-nav-context {
          flex: 1 1 100%;
          max-width: none;
          padding-inline-end: 0;
          padding-bottom: 5px;
          border-inline-end: 0;
          border-bottom: 1px solid var(--border);
        }
        .user-nav.is-user .user-nav-copy {
          max-width: none;
          flex: 1 1 auto;
        }
        .user-nav.is-user .user-nav-rail {
          flex-basis: 100%;
        }
        .user-nav.is-user .user-nav-scroll {
          margin-inline: -3px;
        }
        .user-nav-scroll {
          padding-bottom: 3px;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .user-nav-item,
        .user-nav-fade,
        .user-nav-skeleton {
          transition-duration: 0.001ms;
          animation-duration: 0.001ms;
          animation-iteration-count: 1;
        }
      }
    `,
  ],
})
export class UserNavComponent implements OnInit, OnDestroy {
  @ViewChild('scrollContainer')
  set scrollContainer(ref: ElementRef<HTMLUListElement> | undefined) {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.scrollElement = ref?.nativeElement ?? null;
    if (this.scrollElement && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.scheduleOverflowUpdate());
      this.resizeObserver.observe(this.scrollElement);
    }
    this.scheduleOverflowUpdate();
  }

  readonly model = signal<UserNavModel | null>(null);
  readonly targetUser = signal<Record<string, unknown> | null>(null);
  readonly targetLoading = signal(false);
  readonly overflowStart = signal(false);
  readonly overflowEnd = signal(false);

  readonly targetTitle = computed(() => {
    const info = this.targetUser();
    const name = String(getFieldValue(info, 'displayName') ?? getFieldValue(info, 'name') ?? '').trim();
    if (name) return name;
    return this.i18n.t('userNav.userFallback', this.model()?.targetId ?? '');
  });

  readonly targetSubtitle = computed(() => {
    const info = this.targetUser();
    if (!info) return '';
    const account = String(getFieldValue(info, 'name') ?? '').trim();
    const role = String(getFieldValue(info, 'roleNames') ?? getFieldValue(info, 'roleName') ?? '').trim();
    return [account ? `@${account}` : '', role].filter(Boolean).join(' · ');
  });

  readonly targetInitial = computed(() => {
    const info = this.targetUser();
    const name = String(getFieldValue(info, 'displayName') ?? getFieldValue(info, 'name') ?? '').trim();
    if (!name) return '#';
    return Array.from(name)[0]?.toUpperCase() ?? '#';
  });

  private readonly routerSub: Subscription;
  private readonly summaries = new Map<number, Record<string, unknown> | null>();
  private activeTargetId = 0;
  private summarySeq = 0;
  private scrollElement: HTMLUListElement | null = null;
  private resizeObserver?: ResizeObserver;
  private overflowFrame = 0;

  constructor(
    private readonly router: Router,
    private readonly api: ApiService,
    private readonly userService: UserService,
    private readonly i18n: I18nService,
  ) {
    effect(() => {
      const user = this.userService.user();
      this.rebuildModel(user);
    });
    this.routerSub = this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) this.rebuildModel(this.userService.user());
    });
  }

  ngOnInit() {
    this.rebuildModel(this.userService.user());
  }

  ngOnDestroy() {
    this.routerSub.unsubscribe();
    this.resizeObserver?.disconnect();
    if (this.overflowFrame) cancelAnimationFrame(this.overflowFrame);
    this.summarySeq++;
  }

  /** 横向滚动后刷新两端渐隐。 */
  onScroll() {
    this.updateOverflow();
  }

  private rebuildModel(user: UserInfo | null) {
    const path = this.router.url.split(/[?#]/)[0];
    const tree = this.router.parseUrl(this.router.url);
    const query: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(tree.queryParams ?? {})) query[key] = value;
    const model = buildUserNavModel({
      path,
      query,
      isSystemAdmin: user?.isSystemAdmin === true,
      enableTenant: user?.enableTenant === true,
    });
    this.model.set(model);
    this.syncTargetSummary(model);
    this.scheduleOverflowUpdate();
  }

  private syncTargetSummary(model: UserNavModel | null) {
    if (!model || model.kind !== 'user') {
      this.summarySeq++;
      this.activeTargetId = 0;
      this.targetUser.set(null);
      this.targetLoading.set(false);
      return;
    }

    const targetId = model.targetId;
    if (this.summaries.has(targetId)) {
      this.activeTargetId = targetId;
      this.targetUser.set(this.summaries.get(targetId) ?? null);
      this.targetLoading.set(false);
      return;
    }
    if (this.activeTargetId === targetId) return;

    this.activeTargetId = targetId;
    this.targetUser.set(null);
    this.targetLoading.set(true);
    const seq = ++this.summarySeq;
    void this.api.page
      .getDetail<Record<string, unknown>>('/Admin/User', targetId)
      .then((res) => {
        if (seq !== this.summarySeq) return;
        const data = res?.data && typeof res.data === 'object' ? res.data : null;
        this.summaries.set(targetId, data);
        this.targetUser.set(data);
      })
      .catch(() => {
        if (seq !== this.summarySeq) return;
        this.summaries.set(targetId, null);
        this.targetUser.set(null);
      })
      .finally(() => {
        if (seq !== this.summarySeq) return;
        this.targetLoading.set(false);
        this.scheduleOverflowUpdate();
      });
  }

  private scheduleOverflowUpdate() {
    if (typeof window === 'undefined') return;
    if (this.overflowFrame) cancelAnimationFrame(this.overflowFrame);
    this.overflowFrame = requestAnimationFrame(() => {
      this.overflowFrame = 0;
      this.updateOverflow();
    });
  }

  private updateOverflow() {
    const el = this.scrollElement;
    if (!el) {
      this.overflowStart.set(false);
      this.overflowEnd.set(false);
      return;
    }
    const max = el.scrollWidth - el.clientWidth;
    this.overflowStart.set(max > 1 && el.scrollLeft > 1);
    this.overflowEnd.set(max > 1 && el.scrollLeft < max - 1);
  }
}
