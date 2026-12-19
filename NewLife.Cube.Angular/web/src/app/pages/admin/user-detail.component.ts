import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, effect } from '@angular/core';

import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { combineLatest, type Subscription } from 'rxjs';
import { getFieldValue, type DataField, type PageMeta } from '@newlifex/cube';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzResultModule } from 'ng-zorro-antd/result';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { UserService } from '../../services/user.service';
import { cellText } from '../../utils/cell';
import { resolveError } from '../../utils/http';
import { resolveTargetUserId } from '../../utils/user-nav';
import { TranslatePipe } from '../../utils/translate.pipe';

type ResultStatus = 'success' | 'error' | 'info' | 'warning' | '404' | '403' | '500';

/**
 * 用户详情（管理员查看指定用户）。
 *
 * 路由入口：`/Admin/User/Detail?Id={id}`、`/Admin/User/Detail/{id}`，
 * 以及 Edit 的兼容入口；上方 UserNav 负责在资料详情、关联账号、令牌、
 * OAuth 日志、操作日志、通知记录之间切换。
 *
 * 字段名、显示名与顺序全部取 `/Admin/User/meta`，不手写实体字段标签。
 * 非系统管理员不发起详情请求，直接显示无权限状态。
 */
@Component({
  selector: 'app-user-detail',
  standalone: true,
  imports: [RouterLink, NzButtonModule, NzCardModule, NzResultModule, NzSpinModule, NzTagModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="user-detail-page" data-testid="user-detail-page">
      <div class="page-head">
        <div class="detail-heading">
          <nav class="detail-crumb" aria-label="面包屑">
            <a routerLink="/Admin/User">{{ 'userNav.backToUsers' | t }}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{{ 'userDetail.title' | t }}</span>
          </nav>
          <h1 class="page-title">{{ 'userDetail.title' | t }}</h1>
          <p class="page-subtitle">{{ 'userDetail.desc' | t }}</p>
        </div>
        <div class="page-actions">
          <button nz-button [nzLoading]="loading" [disabled]="!userId || !isAdmin" (click)="retry()">{{ 'common.refresh' | t }}</button>
          <a nz-button routerLink="/Admin/User">{{ 'userNav.backToUsers' | t }}</a>
        </div>
      </div>

      @if (!userId) {
        <nz-result nzStatus="info" [nzTitle]="'userDetail.invalidTitle' | t" [nzSubTitle]="'userDetail.invalidDesc' | t" data-testid="user-detail-invalid">
          <div nz-result-extra><a nz-button nzType="primary" routerLink="/Admin/User">{{ 'userNav.backToUsers' | t }}</a></div>
        </nz-result>
      } @else if (accessDenied) {
        <nz-result nzStatus="403" [nzTitle]="'userDetail.forbiddenTitle' | t" [nzSubTitle]="'userDetail.forbiddenDesc' | t" data-testid="user-detail-forbidden">
          <div nz-result-extra><a nz-button nzType="primary" routerLink="/Admin/User">{{ 'userNav.backToUsers' | t }}</a></div>
        </nz-result>
      } @else if (loading && !detail) {
        <div class="detail-loading" data-testid="user-detail-loading">
          <nz-spin [nzTip]="'common.loading' | t" [nzSpinning]="true"></nz-spin>
          <p class="muted">{{ 'common.loading' | t }}</p>
        </div>
      } @else if (errorTitle) {
        <nz-result [nzStatus]="errorStatus" [nzTitle]="errorTitle" [nzSubTitle]="errorDetail" data-testid="user-detail-error">
          <div nz-result-extra>
            <button nz-button nzType="primary" (click)="retry()">{{ 'common.retry' | t }}</button>
            <a nz-button routerLink="/Admin/User">{{ 'userNav.backToUsers' | t }}</a>
          </div>
        </nz-result>
      } @else if (detail) {
        <nz-spin [nzSpinning]="loading">
          <div data-testid="user-detail-content">
            <nz-card class="summary-card" data-testid="user-detail-summary">
              <div class="summary">
                <span class="summary-avatar" aria-hidden="true">{{ initial() }}</span>
                <div class="summary-copy">
                  <div class="summary-title-row">
                    <h2 class="summary-name" data-testid="user-detail-name" [title]="title()">{{ title() }}</h2>
                    @if (online()) {
                      <nz-tag nzColor="success">{{ 'common.online' | t }}</nz-tag>
                    }
                    @if (enable() === true) {
                      <nz-tag nzColor="success">{{ 'common.enable' | t }}</nz-tag>
                    } @else if (enable() === false) {
                      <nz-tag>{{ 'common.disable' | t }}</nz-tag>
                    }
                  </div>
                  @if (subtitle()) {
                    <p class="summary-subtitle">{{ subtitle() }}</p>
                  }
                </div>
                <span class="summary-id" data-testid="user-detail-id">#{{ userId }}</span>
              </div>
            </nz-card>

            <nz-card class="fields-card">
              <div nz-card-title>{{ 'userDetail.basic' | t }}</div>
              @if (fields.length) {
                <dl class="detail-grid" data-testid="user-detail-fields">
                  @for (field of fields; track field.name) {
                    <div class="detail-item">
                      <dt>{{ field.displayName || field.name }}</dt>
                      <dd>{{ fieldText(field) || '-' }}</dd>
                    </div>
                  }
                </dl>
              } @else {
                <div class="detail-empty">{{ 'userDetail.noFields' | t }}</div>
              }
            </nz-card>
          </div>
        </nz-spin>
      }
    </div>
  `,
  styles: [
    `
      .user-detail-page {
        min-width: 0;
      }
      .detail-heading {
        min-width: 0;
      }
      .detail-crumb {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        margin-bottom: var(--sp-2);
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .detail-crumb a {
        color: var(--text-3);
      }
      .detail-crumb a:hover {
        color: var(--brand);
      }
      .summary-card,
      .fields-card {
        margin-bottom: var(--sp-4);
      }
      .summary {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--sp-4);
      }
      .summary-avatar {
        display: inline-grid;
        place-items: center;
        width: 64px;
        height: 64px;
        flex: none;
        border-radius: var(--radius);
        background: var(--brand-bg);
        color: var(--brand);
        font-size: 24px;
        font-weight: 600;
      }
      .summary-copy {
        flex: 1 1 220px;
        min-width: 0;
      }
      .summary-title-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--sp-2);
      }
      .summary-name {
        margin: 0;
        overflow-wrap: anywhere;
        color: var(--text-1);
        font-size: 20px;
        font-weight: 600;
      }
      .summary-subtitle {
        margin: var(--sp-1) 0 0;
        overflow-wrap: anywhere;
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .summary-id {
        flex: none;
        padding: 2px 8px;
        border-radius: 999px;
        background: var(--bg-fill);
        color: var(--text-2);
        font-family: var(--font-mono);
        font-size: 11px;
      }
      .detail-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: var(--sp-4) var(--sp-5);
        margin: 0;
      }
      .detail-item {
        min-width: 0;
        padding-bottom: var(--sp-3);
        border-bottom: 1px solid var(--border);
      }
      .detail-item dt {
        margin-bottom: var(--sp-1);
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .detail-item dd {
        margin: 0;
        overflow-wrap: anywhere;
        color: var(--text-1);
        font-size: var(--fs-body);
        line-height: 1.65;
      }
      .detail-empty {
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .detail-loading {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--sp-3);
        min-height: 280px;
        padding: var(--sp-6) var(--sp-4);
      }
      .detail-loading p {
        margin: 0;
      }
      @media (max-width: 640px) {
        .detail-grid {
          grid-template-columns: minmax(0, 1fr);
        }
      }
    `,
  ],
})
export class UserDetailComponent implements OnInit, OnDestroy {
  userId = 0;
  loading = true;
  accessDenied = false;
  detail: Record<string, unknown> | null = null;
  fields: DataField[] = [];
  errorTitle = '';
  errorDetail = '';
  errorStatus: ResultStatus = 'error';

  private routeSub?: Subscription;
  private loadSeq = 0;
  private loadingId = 0;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly api: ApiService,
    private readonly userService: UserService,
    private readonly i18n: I18nService,
  ) {
    effect(() => {
      this.userService.user();
      if (this.userId > 0) this.load();
    });
  }

  get isAdmin(): boolean {
    return this.userService.user()?.isSystemAdmin === true;
  }

  ngOnInit() {
    this.routeSub = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(([params, query]) => {
      const nextId = resolveTargetUserId({
        path: this.router.url.split(/[?#]/)[0],
        params: { id: params.get('id') ?? '' },
        query: this.queryRecord(query),
      });
      if (nextId !== this.userId) {
        this.loadSeq++;
        this.loadingId = 0;
        this.detail = null;
        this.fields = [];
        this.errorTitle = '';
        this.errorDetail = '';
        this.userId = nextId;
      }
      if (!this.userId) {
        this.loading = false;
        this.accessDenied = false;
        return;
      }
      this.load();
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.loadSeq++;
  }

  retry() {
    this.load(true);
  }

  title(): string {
    const info = this.detail ?? {};
    const name = String(getFieldValue(info, 'displayName') ?? getFieldValue(info, 'name') ?? '').trim();
    return name || this.i18n.t('userNav.userFallback', this.userId);
  }

  subtitle(): string {
    const info = this.detail ?? {};
    const account = String(getFieldValue(info, 'name') ?? '').trim();
    const role = String(getFieldValue(info, 'roleNames') ?? getFieldValue(info, 'roleName') ?? '').trim();
    return [account ? `@${account}` : '', role].filter(Boolean).join(' · ');
  }

  initial(): string {
    const info = this.detail ?? {};
    const name = String(getFieldValue(info, 'displayName') ?? getFieldValue(info, 'name') ?? '').trim();
    return name ? (Array.from(name)[0]?.toUpperCase() ?? '?') : '#';
  }

  online(): boolean {
    return getFieldValue(this.detail, 'online') === true;
  }

  enable(): boolean | null {
    const value = getFieldValue(this.detail, 'enable');
    return typeof value === 'boolean' ? value : null;
  }

  fieldText(field: DataField): string {
    return cellText(field, getFieldValue(this.detail, field.name), this.i18n.lang());
  }

  private queryRecord(query: ParamMap): Record<string, unknown> {
    const record: Record<string, unknown> = {};
    query.keys.forEach((key) => {
      const value = query.get(key);
      if (value !== null) record[key] = value;
    });
    return record;
  }

  private load(force = false) {
    if (!this.userId) return;
    const user = this.userService.user();
    if (!user) {
      this.loading = true;
      this.accessDenied = false;
      return;
    }
    if (user.isSystemAdmin !== true) {
      this.loadSeq++;
      this.loading = false;
      this.accessDenied = true;
      this.detail = null;
      this.fields = [];
      this.errorTitle = '';
      this.errorDetail = '';
      return;
    }

    this.accessDenied = false;
    if (!force && this.loading && this.loadingId === this.userId) return;

    const id = this.userId;
    const seq = ++this.loadSeq;
    this.loadingId = id;
    this.loading = true;
    this.errorTitle = '';
    this.errorDetail = '';
    void Promise.all([
      this.api.page.getPage('/Admin/User'),
      this.api.page.getDetail<Record<string, unknown>>('/Admin/User', id),
    ])
      .then(([metaRes, detailRes]) => {
        if (seq !== this.loadSeq) return;
        const meta = (metaRes?.data ?? null) as PageMeta | null;
        const payload = detailRes?.data;
        this.fields = this.detailFields(meta);
        this.detail = payload && typeof payload === 'object' ? payload : null;
        if (!this.detail) {
          this.errorStatus = '404';
          this.errorTitle = this.i18n.t('userDetail.notFoundTitle');
          this.errorDetail = this.i18n.t('userDetail.notFoundDesc', id);
        }
      })
      .catch((error) => {
        if (seq !== this.loadSeq) return;
        this.detail = null;
        this.fields = [];
        const resolved = resolveError(error);
        if (resolved.kind === 'forbidden' || resolved.kind === 'unauthorized') {
          this.errorStatus = '403';
          this.errorTitle = this.i18n.t('userDetail.forbiddenTitle');
          this.errorDetail = this.i18n.t('userDetail.forbiddenDesc');
        } else if (resolved.kind === 'not-found') {
          this.errorStatus = '404';
          this.errorTitle = this.i18n.t('userDetail.notFoundTitle');
          this.errorDetail = this.i18n.t('userDetail.notFoundDesc', id);
        } else {
          this.errorStatus = 'error';
          this.errorTitle = this.i18n.t('userDetail.loadFailedTitle');
          this.errorDetail = this.i18n.t('userDetail.loadFailedDesc');
        }
      })
      .finally(() => {
        if (seq === this.loadSeq) this.loading = false;
      });
  }

  private detailFields(meta: PageMeta | null): DataField[] {
    const source = meta?.detail ?? meta?.fields?.form?.detail ?? [];
    return source.filter(
      (field) =>
        !!field?.name &&
        field.visible !== false &&
        !['avatar', 'avatarimage'].includes(field.name.toLowerCase()),
    );
  }
}
