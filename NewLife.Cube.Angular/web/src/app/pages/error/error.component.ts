import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzResultModule } from 'ng-zorro-antd/result';
import { AppService } from '../../services/app.service';
import { UserService } from '../../services/user.service';
import { TranslatePipe } from '../../utils/translate.pipe';

/**
 * 状态页（B-08 / J-03）。
 *
 * 403 无权限、404 未找到、401 登录过期、429 限流（带倒计时）、500 服务端错误、
 * 离线与维护中；全部文案走词表。
 */
@Component({
  selector: 'app-error-page',
  standalone: true,
  imports: [RouterLink, NzButtonModule, NzResultModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="error-page">
      <nz-result [nzStatus]="resultStatus" [nzTitle]="title" [nzSubTitle]="message">
        <div nz-result-extra>
          @if (tenantContext) {
            <p class="tenant-tip" data-testid="error-tenant-tip">{{ 'tenant.current' | t }}: {{ tenantContext }}</p>
          }
          @if (status === 429 && countdown > 0) {
            <span class="muted">{{ appService.t('error.retryAfter', countdown) }}</span>
          }
          <button nz-button nzType="primary" (click)="retry()">{{ appService.t('common.retry') }}</button>
          <a nz-button routerLink="/home">{{ appService.t('error.home') }}</a>
          @if (canSwitchTenant) {
            <a nz-button routerLink="/profile/tenants">{{ appService.t('tenant.myTenants') | t }}</a>
          }
          @if (status === 401 || (status === 403 && !userService.isLoggedIn())) {
            <button nz-button type="button" (click)="goLogin()">{{ appService.t('nav.login') }}</button>
          }
        </div>
      </nz-result>
      <div class="error-code mono">{{ status }}</div>
    </div>
  `,
  styles: [
    `
      .error-page {
        max-width: 640px;
        margin: 8vh auto 0;
        text-align: center;
      }
      .error-code {
        color: var(--text-4);
        font-size: var(--fs-caption);
        letter-spacing: 0.08em;
      }
      .tenant-tip {
        margin: 0 0 12px;
        color: var(--text-2);
      }
    `,
  ],
})
export class ErrorPageComponent implements OnInit, OnDestroy {
  status = 404;
  title = '';
  message = '';
  resultStatus: 'success' | 'error' | 'info' | 'warning' | '404' | '403' | '500' = '404';
  countdown = 0;

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    public appService: AppService,
    public userService: UserService,
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit() {
    this.status = Number(this.route.snapshot.paramMap.get('status') ?? 404) || 404;
    const retryAfter = Number(this.route.snapshot.queryParamMap.get('retryAfter') ?? 0) || 0;
    if (retryAfter > 0) this.startCountdown(retryAfter);
    this.applyStatus();
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** 当前租户说明：仅 403 且租户内无权限提示开启时显示 */
  get tenantContext(): string {
    if (this.status !== 403) return '';
    const user = this.userService.user();
    if (!user || Number(user.tenantId ?? 0) <= 0 || user.tenantDeniedTip === false) return '';
    return user.tenantName || user.tenantCode || `#${user.tenantId}`;
  }

  /** 是否提供切换租户出口（不受提示开关影响） */
  get canSwitchTenant(): boolean {
    return this.status === 403 && this.userService.user()?.enableTenant === true;
  }

  private applyStatus() {
    const status = this.status;
    if (status === 403) {
      this.title = this.appService.t('error.403');
      this.message = this.appService.t('error.403Hint');
      this.resultStatus = '403';
    } else if (status === 401) {
      this.title = this.appService.t('error.401');
      this.message = this.appService.t('error.401Hint');
      this.resultStatus = '403';
    } else if (status === 429) {
      this.title = this.appService.t('error.429');
      this.message = this.appService.t('error.429Hint');
      this.resultStatus = 'warning';
    } else if (status === 503) {
      this.title = this.appService.t('error.maintenance');
      this.message = this.appService.t('error.maintenanceHint');
      this.resultStatus = 'warning';
    } else if (status >= 500) {
      this.title = this.appService.t('error.500');
      this.message = this.appService.t('error.500Hint');
      this.resultStatus = '500';
    } else if (status === 0) {
      this.title = this.appService.t('error.offline');
      this.message = this.appService.t('error.offlineHint');
      this.resultStatus = 'warning';
    } else {
      this.title = this.appService.t('error.404');
      this.message = this.appService.t('error.404Hint');
      this.resultStatus = '404';
    }
  }

  private startCountdown(seconds: number) {
    this.countdown = Math.max(0, Math.trunc(seconds));
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => {
      this.countdown -= 1;
      if (this.countdown <= 0) {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
      }
    }, 1000);
  }

  retry() {
    if (this.status === 429 && this.countdown > 0) return;
    const back = history.length > 1;
    if (back) history.back();
    else void this.router.navigate(['/home']);
  }

  goLogin() {
    void this.router.navigate(['/login'], { queryParams: { redirect: '/home' } });
  }
}
