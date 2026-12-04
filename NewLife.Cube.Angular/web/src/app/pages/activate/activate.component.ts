import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzResultModule } from 'ng-zorro-antd/result';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ApiService } from '../../services/api.service';
import { AppService } from '../../services/app.service';
import { guessChannel, maskAccount, parseActivateParams } from '../../utils/activate';
import { resolveError } from '../../utils/http';
import { TranslatePipe } from '../../utils/translate.pipe';

type ActivateState = 'idle' | 'loading' | 'success' | 'expired' | 'error';

/**
 * 账号激活页（A-04）。
 *
 * 路由 `/activate` 必须放在布局 `**` 之前，否则会被动态页吞掉。
 * - 邮件/短信链接：带 token 与 account 自动提交；
 * - 验证码激活：输入账号 → 发送验证码 → 提交；
 * - 成功后引导登录，链接过期时提示重发。
 */
@Component({
  selector: 'app-activate',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzInputModule,
    NzRadioModule,
    NzResultModule,
    NzSpinModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="activate-wrap">
      <nz-card class="activate-card" [nzBordered]="false">
        @if (state === 'loading') {
          <nz-spin [nzTip]="'activate.loading' | t" style="display: block; padding: 48px 0"></nz-spin>
        } @else if (state === 'success') {
          <nz-result nzStatus="success" [nzTitle]="'activate.successTitle' | t" [nzSubTitle]="successHint">
            <div nz-result-extra>
              <button nz-button nzType="primary" (click)="goLogin()">{{ 'activate.loginNow' | t }}</button>
            </div>
          </nz-result>
        } @else if (state === 'expired') {
          <nz-result nzStatus="warning" [nzTitle]="'activate.expiredTitle' | t" [nzSubTitle]="'activate.expiredHint' | t">
            <div nz-result-extra>
              <button nz-button nzType="primary" [nzLoading]="sending" (click)="resend()">{{ 'auth.resend' | t }}</button>
              <button nz-button (click)="switchToCode()">{{ 'activate.useCode' | t }}</button>
            </div>
          </nz-result>
        } @else {
          <div class="activate-head">
            @if (appService.siteConfig()?.logo) {
              <img [src]="appService.siteConfig()!.logo" alt="" class="activate-logo" />
            }
            <h2>{{ 'activate.title' | t }}</h2>
            <p class="muted">{{ 'activate.hint' | t }}</p>
          </div>

          @if (errorMessage) {
            <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="activate-alert"></nz-alert>
          }
          @if (maskedTarget) {
            <nz-alert nzType="info" [nzMessage]="'activate.sentTo' | t: maskedTarget" nzShowIcon class="activate-alert"></nz-alert>
          }

          <form nz-form nzLayout="vertical" (ngSubmit)="submitCode()">
            <nz-form-item>
              <nz-form-label [nzNoColon]="true">{{ 'activate.account' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="account" name="account" [placeholder]="'activate.accountPlaceholder' | t" autocomplete="username" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label [nzNoColon]="true">{{ 'common.channel' | t }}</nz-form-label>
              <nz-form-control>
                <nz-radio-group [(ngModel)]="channel" name="channel">
                  <label nz-radio nzValue="Mail">{{ 'common.email' | t }}</label>
                  <label nz-radio nzValue="Sms">{{ 'common.mobile' | t }}</label>
                </nz-radio-group>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label [nzNoColon]="true">{{ 'common.code' | t }}</nz-form-label>
              <nz-form-control>
                <div class="code-row">
                  <input nz-input [(ngModel)]="code" name="code" [placeholder]="'login.captchaPlaceholder' | t" autocomplete="one-time-code" />
                  <button nz-button type="button" [disabled]="countdown > 0 || sending" [nzLoading]="sending" (click)="resend()">
                    {{ countdown > 0 ? ('activate.resendIn' | t: countdown) : ('common.getCode' | t) }}
                  </button>
                </div>
              </nz-form-control>
            </nz-form-item>
            <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="submitting">{{ 'activate.submit' | t }}</button>
            <div class="activate-links">
              <a routerLink="/login">{{ 'register.backLogin' | t }}</a>
              <a routerLink="/register">{{ 'activate.noAccount' | t }}</a>
            </div>
          </form>
        }
      </nz-card>
    </div>
  `,
  styles: [
    `
      .activate-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        padding: var(--sp-4);
        background: var(--bg-page);
      }
      .activate-card {
        width: 480px;
        max-width: 100%;
      }
      .activate-head {
        text-align: center;
        margin-bottom: var(--sp-4);
      }
      .activate-head h2 {
        margin: var(--sp-2) 0 var(--sp-1);
        font-size: var(--fs-page-title);
      }
      .activate-head p {
        margin: 0;
        font-size: var(--fs-caption);
      }
      .activate-logo {
        width: 48px;
        height: 48px;
        object-fit: contain;
      }
      .activate-alert {
        margin-bottom: var(--sp-3);
      }
      .code-row {
        display: flex;
        gap: var(--sp-2);
      }
      .activate-links {
        display: flex;
        justify-content: space-between;
        margin-top: var(--sp-3);
        font-size: var(--fs-caption);
      }
    `,
  ],
})
export class ActivateComponent implements OnInit, OnDestroy {
  state: ActivateState = 'idle';
  account = '';
  code = '';
  channel: 'Mail' | 'Sms' = 'Mail';
  countdown = 0;
  sending = false;
  submitting = false;
  errorMessage = '';
  maskedTarget = '';
  successHint = '';

  private token = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    public appService: AppService,
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    private message: NzMessageService,
  ) {
    this.successHint = appService.t('activate.successHint');
  }

  async ngOnInit() {
    void this.appService.fetchSiteConfig();
    const snapshot = this.route.snapshot;
    const query = new URLSearchParams(snapshot.queryParams as Record<string, string>).toString();
    const params = parseActivateParams(`?${query}${typeof window !== 'undefined' ? window.location.hash : ''}`);
    this.token = params.token;
    this.account = params.account;
    this.channel = params.channel;
    if (this.account) this.maskedTarget = maskAccount(this.account);
    if (this.token) await this.activateByLink();
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async activateByLink() {
    this.state = 'loading';
    this.errorMessage = '';
    try {
      const res = await this.api.user.activateByLink(this.token, this.account);
      if (res.data?.activated !== false) {
        this.state = 'success';
        this.successHint = this.appService.t('activate.accountActivated', maskAccount(this.account));
      } else {
        this.state = 'expired';
      }
    } catch (error) {
      const resolved = resolveError(error);
      if (/expired|过期|失效|invalid|not found|不存在/i.test(resolved.message)) this.state = 'expired';
      else {
        this.state = 'error';
        this.errorMessage = resolved.message || this.appService.t('activate.errFailed');
      }
    }
  }

  switchToCode() {
    this.state = 'idle';
    this.errorMessage = '';
  }

  async resend() {
    if (!this.account) {
      this.message.warning(this.appService.t('activate.errPhoneRequired'));
      return;
    }
    this.sending = true;
    this.errorMessage = '';
    try {
      this.channel = this.channel || guessChannel(this.account);
      const res = await this.api.user.sendActivateCode(this.channel, this.account.trim());
      this.maskedTarget = maskAccount(res.data?.target || this.account);
      this.message.success(this.appService.t('activate.msgSent'));
      this.startCountdown();
      if (this.state === 'expired') this.state = 'idle';
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.appService.t('activate.errSendFailed');
    } finally {
      this.sending = false;
    }
  }

  async submitCode() {
    if (!this.account) {
      this.message.warning(this.appService.t('activate.errPhoneRequired'));
      return;
    }
    if (!this.code) {
      this.message.warning(this.appService.t('activate.errCodeRequired'));
      return;
    }
    this.submitting = true;
    this.errorMessage = '';
    try {
      const res = await this.api.user.activateByCode({
        channel: this.channel,
        account: this.account.trim(),
        code: this.code.trim(),
      });
      if (res.data?.activated !== false) {
        this.state = 'success';
        this.successHint = this.appService.t('activate.accountActivated', maskAccount(this.account));
      } else {
        this.errorMessage = this.appService.t('activate.errCodeInvalid');
      }
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.appService.t('activate.errFailed');
    } finally {
      this.submitting = false;
    }
  }

  goLogin() {
    const queryParams: Record<string, string> = {};
    if (this.account) queryParams['account'] = this.account;
    void this.router.navigate(['/login'], { queryParams: Object.keys(queryParams).length ? queryParams : undefined });
  }

  private startCountdown() {
    if (this.timer) clearInterval(this.timer);
    this.countdown = 60;
    this.timer = setInterval(() => {
      this.countdown -= 1;
      if (this.countdown <= 0) {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
      }
    }, 1000);
  }
}
