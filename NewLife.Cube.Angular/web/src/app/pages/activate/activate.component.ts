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
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="activate-wrap">
      <nz-card class="activate-card" [nzBordered]="false">
        @if (state === 'loading') {
          <nz-spin nzTip="正在激活账号…" style="display: block; padding: 48px 0"></nz-spin>
        } @else if (state === 'success') {
          <nz-result nzStatus="success" nzTitle="账号已激活" [nzSubTitle]="successHint">
            <div nz-result-extra>
              <button nz-button nzType="primary" (click)="goLogin()">立即登录</button>
            </div>
          </nz-result>
        } @else if (state === 'expired') {
          <nz-result nzStatus="warning" nzTitle="激活链接已失效" nzSubTitle="链接可能已过期或已被使用，可以重新发送激活信息。">
            <div nz-result-extra>
              <button nz-button nzType="primary" [nzLoading]="sending" (click)="resend()">重新发送</button>
              <button nz-button (click)="switchToCode()">使用验证码激活</button>
            </div>
          </nz-result>
        } @else {
          <div class="activate-head">
            @if (appService.siteConfig()?.logo) {
              <img [src]="appService.siteConfig()!.logo" alt="" class="activate-logo" />
            }
            <h2>账号激活</h2>
            <p class="muted">请输入注册时使用的邮箱或手机号，获取验证码完成激活</p>
          </div>

          @if (errorMessage) {
            <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="activate-alert"></nz-alert>
          }
          @if (maskedTarget) {
            <nz-alert nzType="info" [nzMessage]="'激活信息已发送至 ' + maskedTarget" nzShowIcon class="activate-alert"></nz-alert>
          }

          <form nz-form nzLayout="vertical" (ngSubmit)="submitCode()">
            <nz-form-item>
              <nz-form-label [nzNoColon]="true">邮箱或手机号</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="account" name="account" placeholder="请输入邮箱或手机号" autocomplete="username" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label [nzNoColon]="true">渠道</nz-form-label>
              <nz-form-control>
                <nz-radio-group [(ngModel)]="channel" name="channel">
                  <label nz-radio nzValue="Mail">邮箱</label>
                  <label nz-radio nzValue="Sms">手机</label>
                </nz-radio-group>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label [nzNoColon]="true">验证码</nz-form-label>
              <nz-form-control>
                <div class="code-row">
                  <input nz-input [(ngModel)]="code" name="code" placeholder="请输入验证码" autocomplete="one-time-code" />
                  <button nz-button type="button" [disabled]="countdown > 0 || sending" [nzLoading]="sending" (click)="resend()">
                    {{ countdown > 0 ? countdown + 's 后重发' : '获取验证码' }}
                  </button>
                </div>
              </nz-form-control>
            </nz-form-item>
            <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="submitting">激活账号</button>
            <div class="activate-links">
              <a routerLink="/login">返回登录</a>
              <a routerLink="/register">没有账号？立即注册</a>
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
  successHint = '账号已激活，请使用新账号登录。';

  private token = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    public appService: AppService,
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    private message: NzMessageService,
  ) {}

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
        this.successHint = `账号 ${maskAccount(this.account)} 已激活，请登录。`;
      } else {
        this.state = 'expired';
      }
    } catch (error) {
      const resolved = resolveError(error);
      if (/expired|过期|失效|invalid|not found|不存在/i.test(resolved.message)) this.state = 'expired';
      else {
        this.state = 'error';
        this.errorMessage = resolved.message || '激活失败，请使用验证码激活';
      }
    }
  }

  switchToCode() {
    this.state = 'idle';
    this.errorMessage = '';
  }

  async resend() {
    if (!this.account) {
      this.message.warning('请输入邮箱或手机号');
      return;
    }
    this.sending = true;
    this.errorMessage = '';
    try {
      this.channel = this.channel || guessChannel(this.account);
      const res = await this.api.user.sendActivateCode(this.channel, this.account.trim());
      this.maskedTarget = maskAccount(res.data?.target || this.account);
      this.message.success('激活信息已发送');
      this.startCountdown();
      if (this.state === 'expired') this.state = 'idle';
    } catch (error) {
      this.errorMessage = resolveError(error).message || '发送失败';
    } finally {
      this.sending = false;
    }
  }

  async submitCode() {
    if (!this.account) {
      this.message.warning('请输入邮箱或手机号');
      return;
    }
    if (!this.code) {
      this.message.warning('请输入验证码');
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
        this.successHint = `账号 ${maskAccount(this.account)} 已激活，请登录。`;
      } else {
        this.errorMessage = '激活失败，请检查验证码';
      }
    } catch (error) {
      this.errorMessage = resolveError(error).message || '激活失败';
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
