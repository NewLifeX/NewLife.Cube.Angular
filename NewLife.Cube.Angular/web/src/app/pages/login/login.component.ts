import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzMessageService } from 'ng-zorro-antd/message';
import type { LoginConfig, LoginResult, OAuthProvider } from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { UserService } from '../../services/user.service';
import { AppService } from '../../services/app.service';
import { resolveRegisterTenant } from '../../utils/register';
import {
  resolveLoginAbilities,
  resolveLoginOutcome,
  resolveLoginRedirect,
  saveTenant,
  type LoginAbilities,
} from '../../utils/auth';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    NzCardModule, NzFormModule, NzInputModule, NzButtonModule,
    NzDividerModule, NzAlertModule, NzCheckboxModule, NzModalModule, NzTabsModule,
  ],
  template: `
    <div class="login-wrap" [style.background-image]="backgroundStyle">
      <nz-card class="login-card" [nzBordered]="false">
        <div class="login-header">
          @if (appService.siteConfig()?.logo) {
            <img class="login-logo" [src]="appService.siteConfig()!.logo" alt="" />
          }
          <h2>{{ appService.siteConfig()?.name || '魔方管理平台' }}</h2>
          @if (appService.siteConfig()?.loginTip) {
            <p class="login-tip">{{ appService.siteConfig()!.loginTip }}</p>
          }
        </div>

        @if (pendingMessage) {
          <nz-alert nzType="warning" [nzMessage]="pendingMessage" nzShowIcon class="login-alert">
            <button nz-button nzType="link" nzSize="small" (click)="resendActivation()">重新发送</button>
          </nz-alert>
        }
        @if (errorMessage) {
          <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="login-alert"></nz-alert>
        }

        @if (abilities.password || abilities.sms || abilities.mail) {
          <nz-tabset [nzSelectedIndex]="activeTab" (nzSelectedIndexChange)="activeTab = $event">
            @if (abilities.password) {
              <nz-tab nzTitle="密码登录">
                <form nz-form (ngSubmit)="handlePasswordLogin()">
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">用户名</nz-form-label>
                    <nz-form-control>
                      <input nz-input [(ngModel)]="username" name="username" placeholder="请输入用户名" autocomplete="username" />
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">密码</nz-form-label>
                    <nz-form-control>
                      <input nz-input type="password" [(ngModel)]="password" name="password" placeholder="请输入密码" autocomplete="current-password" />
                    </nz-form-control>
                  </nz-form-item>
                  @if (abilities.captcha) {
                    <nz-form-item>
                      <nz-form-label [nzNoColon]="true">验证码</nz-form-label>
                      <nz-form-control>
                        <div class="captcha-row">
                          <input nz-input [(ngModel)]="captchaCode" name="captchaCode" placeholder="请输入验证码" class="captcha-input" />
                          <span class="captcha-image" title="点击刷新" (click)="refreshCaptcha()" [innerHTML]="captchaHtml"></span>
                        </div>
                      </nz-form-control>
                    </nz-form-item>
                  }
                  @if (abilities.enableTenant) {
                    <nz-form-item>
                      <nz-form-label [nzNoColon]="true">租户编码</nz-form-label>
                      <nz-form-control>
                        <input nz-input [(ngModel)]="tenantCode" name="tenantCode" placeholder="请输入租户编码" />
                      </nz-form-control>
                    </nz-form-item>
                  }
                  <nz-form-item>
                    <label nz-checkbox [(ngModel)]="remember" name="remember">记住登录状态</label>
                  </nz-form-item>
                  <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="loading">登录</button>
                </form>
              </nz-tab>
            }

            @if (abilities.sms) {
              <nz-tab nzTitle="手机验证码">
                <form nz-form>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">手机号</nz-form-label>
                    <nz-form-control>
                      <input nz-input [(ngModel)]="smsAccount" name="smsAccount" placeholder="请输入手机号" />
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">验证码</nz-form-label>
                    <nz-form-control>
                      <div class="captcha-row">
                        <input nz-input [(ngModel)]="smsCode" name="smsCode" placeholder="请输入验证码" class="captcha-input" />
                        <button nz-button type="button" [disabled]="smsCountdown > 0" (click)="sendLoginCode('mobile')">
                          {{ smsCountdown > 0 ? smsCountdown + 's 后重发' : '获取验证码' }}
                        </button>
                      </div>
                    </nz-form-control>
                  </nz-form-item>
                  <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="codeLoading" (click)="handleCodeLogin('mobile')">登录</button>
                </form>
              </nz-tab>
            }

            @if (abilities.mail) {
              <nz-tab nzTitle="邮箱验证码">
                <form nz-form>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">邮箱</nz-form-label>
                    <nz-form-control>
                      <input nz-input [(ngModel)]="mailAccount" name="mailAccount" placeholder="请输入邮箱地址" />
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">验证码</nz-form-label>
                    <nz-form-control>
                      <div class="captcha-row">
                        <input nz-input [(ngModel)]="mailCode" name="mailCode" placeholder="请输入验证码" class="captcha-input" />
                        <button nz-button type="button" [disabled]="mailCountdown > 0" (click)="sendLoginCode('mail')">
                          {{ mailCountdown > 0 ? mailCountdown + 's 后重发' : '获取验证码' }}
                        </button>
                      </div>
                    </nz-form-control>
                  </nz-form-item>
                  <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="mailLoading" (click)="handleCodeLogin('mail')">登录</button>
                </form>
              </nz-tab>
            }
          </nz-tabset>
        }

        @if (oauthProviders.length) {
          <nz-divider nzText="第三方登录"></nz-divider>
          <div class="oauth-list">
            @for (p of oauthProviders; track p.name) {
              <a class="oauth-item" [title]="p.nickName || p.name" (click)="oauthLogin(p.name)">
                @if (p.logo) {
                  <img class="oauth-logo" [src]="p.logo" [alt]="p.nickName || p.name" />
                } @else {
                  <span class="oauth-fallback">{{ (p.nickName || p.name).charAt(0) }}</span>
                }
                <span class="oauth-name">{{ p.nickName || p.name }}</span>
              </a>
            }
          </div>
        }

        @if (abilities.registerEnabled) {
          <div class="login-link">
            还没有账号？
            <button nz-button nzType="link" nzSize="small" (click)="goRegister()">立即注册</button>
          </div>
        }
        @if (abilities.forgotEnabled) {
          <div class="login-link">
            <button nz-button nzType="link" nzSize="small" (click)="goForgotPassword()">忘记密码？</button>
          </div>
        }

        @if (copyrightHtml || appService.siteConfig()?.registration) {
          <div class="login-footer">
            <div [innerHTML]="copyrightHtml"></div>
            @if (appService.siteConfig()?.registration) {
              <a href="https://www.beianx.cn/" target="_blank" rel="noopener noreferrer">{{ appService.siteConfig()!.registration }}</a>
            }
          </div>
        }
      </nz-card>
    </div>

    <nz-modal
      [(nzVisible)]="mfaVisible"
      nzTitle="二步验证"
      [nzOkLoading]="mfaLoading"
      (nzOnOk)="submitMfa()"
      [nzMaskClosable]="false"
      [nzWidth]="440">
      <ng-container *nzModalContent>
        @if (mfaError) {
          <nz-alert nzType="error" [nzMessage]="mfaError" nzShowIcon class="login-alert"></nz-alert>
        }
        <p class="mfa-tip">请输入 Authenticator App 验证码或备用码</p>
        <input nz-input [(ngModel)]="mfaCode" placeholder="验证码" (keyup.enter)="submitMfa()" />
      </ng-container>
    </nz-modal>
  `,
  styles: [
    `
      .login-wrap {
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 100vh;
        background: linear-gradient(135deg, #1890ff 0%, #722ed1 100%);
        background-size: cover;
        background-position: center;
      }
      .login-card {
        width: 440px;
      }
      .login-header {
        text-align: center;
        margin-bottom: 16px;
      }
      .login-logo {
        width: 52px;
        height: 52px;
        margin-bottom: 8px;
        object-fit: contain;
      }
      .login-header h2 {
        margin: 0 0 4px;
        font-size: 20px;
      }
      .login-tip {
        margin: 0;
        font-size: 13px;
        color: var(--cube-text-secondary);
      }
      .login-alert {
        margin-bottom: 12px;
      }
      .captcha-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .captcha-input {
        flex: 1;
      }
      .captcha-image {
        width: 108px;
        height: 32px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid #d9d9d9;
        border-radius: 4px;
        cursor: pointer;
        overflow: hidden;
      }
      .captcha-image :is(img, svg) {
        width: 100%;
        height: 100%;
      }
      .oauth-list {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        justify-content: center;
      }
      .oauth-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        cursor: pointer;
        color: inherit;
        text-decoration: none;
      }
      .oauth-logo {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        object-fit: contain;
      }
      .oauth-fallback {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: rgba(127, 127, 127, 0.16);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        font-weight: 600;
      }
      .oauth-name {
        max-width: 96px;
        margin-top: 4px;
        font-size: 12px;
        line-height: 1.3;
        text-align: center;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: normal;
        word-break: break-all;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
      }
      .login-link {
        text-align: center;
        margin-top: 6px;
        font-size: 13px;
        color: var(--cube-text-secondary);
      }
      .login-footer {
        margin-top: 16px;
        text-align: center;
        font-size: 12px;
        color: var(--cube-text-secondary);
      }
      .login-footer a {
        color: var(--cube-text-secondary);
        text-decoration: none;
      }
      .mfa-tip {
        margin-bottom: 8px;
        color: var(--cube-text-secondary);
      }
    `,
  ],
})
export class LoginComponent implements OnInit, OnDestroy {
  username = '';
  password = '';
  captchaCode = '';
  remember = false;
  tenantCode = '';

  smsAccount = '';
  smsCode = '';
  mailAccount = '';
  mailCode = '';
  smsCountdown = 0;
  mailCountdown = 0;

  activeTab = 0;
  loading = false;
  codeLoading = false;
  mailLoading = false;
  oauthProviders: OAuthProvider[] = [];
  abilities: LoginAbilities = resolveLoginAbilities(null);

  errorMessage = '';
  pendingMessage = '';
  pendingAccount = '';
  pendingChannel = 'Mail';

  captchaId = '';
  captchaHtml: SafeHtml | null = null;
  copyrightHtml: SafeHtml | null = null;
  backgroundStyle = '';

  mfaVisible = false;
  mfaToken = '';
  mfaCode = '';
  mfaError = '';
  mfaLoading = false;

  /** 租户查询参数 */
  private tenant: { appId?: string; tenantCode?: string } = {};
  private timers: ReturnType<typeof setInterval>[] = [];

  constructor(
    private api: ApiService,
    private userService: UserService,
    public appService: AppService,
    private router: Router,
    private route: ActivatedRoute,
    private message: NzMessageService,
    private sanitizer: DomSanitizer,
  ) {}

  async ngOnInit() {
    this.tenant = resolveRegisterTenant(this.route.snapshot.queryParams as Record<string, unknown>);
    if (this.tenant.tenantCode) this.tenantCode = this.tenant.tenantCode;
    if (this.api.api.tokenManager.getToken()) {
      await this.router.navigateByUrl(this.redirect());
      return;
    }

    await this.appService.fetchSiteConfig();
    const site = this.appService.siteConfig();
    this.copyrightHtml = site?.copyright ? this.sanitizer.bypassSecurityTrustHtml(site.copyright) : null;
    if (site?.loginBackground) this.backgroundStyle = `url(${site.loginBackground})`;

    try {
      const res = await this.api.user.getLoginConfig(this.tenant.tenantCode);
      const config: LoginConfig | null = res.data ?? null;
      this.abilities = resolveLoginAbilities(config);
      this.oauthProviders = config?.oauth ?? [];
      if (config?.code && !this.tenantCode) this.tenantCode = config.code;
      if (this.abilities.captcha) await this.refreshCaptcha();
    } catch {
      // 登录页配置加载失败不阻塞密码登录
    }
  }

  ngOnDestroy() {
    for (const timer of this.timers) clearInterval(timer);
  }

  private redirect(): string {
    return resolveLoginRedirect(this.route.snapshot.queryParamMap.get('redirect'));
  }

  async refreshCaptcha() {
    try {
      const res = await this.api.user.getCaptcha();
      this.captchaId = res.data?.captchaId ?? '';
      this.captchaHtml = this.toCaptchaHtml(res.data?.image ?? '');
      this.captchaCode = '';
    } catch {
      this.captchaHtml = null;
    }
  }

  private toCaptchaHtml(image: string): SafeHtml | null {
    if (!image) return null;
    if (image.startsWith('data:') || image.startsWith('/')) {
      return this.sanitizer.bypassSecurityTrustHtml(`<img src="${image}" alt="验证码" />`);
    }
    return this.sanitizer.bypassSecurityTrustHtml(image);
  }

  async handlePasswordLogin() {
    this.errorMessage = '';
    if (!this.username || !this.password) {
      this.message.warning('请输入用户名和密码');
      return;
    }
    if (this.abilities.captcha && !this.captchaCode) {
      this.message.warning('请输入验证码');
      return;
    }
    this.loading = true;
    try {
      if (this.abilities.enableTenant) saveTenant(this.tenantCode.trim());
      const res = await this.userService.login(this.username, this.password, {
        captchaId: this.captchaId || undefined,
        captchaCode: this.captchaCode || undefined,
        remember: this.remember,
      });
      await this.handleLoginResult(res);
    } catch (error) {
      this.errorMessage = this.errorText(error, '登录失败');
      this.message.error(this.errorMessage);
      if (this.abilities.captcha) await this.refreshCaptcha();
    } finally {
      this.loading = false;
    }
  }

  async handleCodeLogin(category: 'mobile' | 'mail') {
    this.errorMessage = '';
    const account = (category === 'mobile' ? this.smsAccount : this.mailAccount).trim();
    const code = (category === 'mobile' ? this.smsCode : this.mailCode).trim();
    if (!account) {
      this.message.warning(category === 'mobile' ? '请输入手机号' : '请输入邮箱地址');
      return;
    }
    if (!code) {
      this.message.warning('请输入验证码');
      return;
    }
    if (category === 'mobile') this.codeLoading = true;
    else this.mailLoading = true;
    try {
      if (this.abilities.enableTenant) saveTenant(this.tenantCode.trim());
      const res = await this.userService.loginByCode(account, code, category);
      await this.handleLoginResult(res);
    } catch (error) {
      this.errorMessage = this.errorText(error, '登录失败');
      this.message.error(this.errorMessage);
    } finally {
      this.codeLoading = false;
      this.mailLoading = false;
    }
  }

  private async handleLoginResult(res: { code?: number; message?: string | null; data?: unknown }) {
    const outcome = resolveLoginOutcome(res);
    switch (outcome.kind) {
      case 'success':
        this.message.success(outcome.message || '登录成功');
        await this.router.navigateByUrl(this.redirect());
        return;
      case 'captcha':
        this.abilities = { ...this.abilities, captcha: true };
        if (outcome.captchaId) this.captchaId = outcome.captchaId;
        if (outcome.captchaImage) this.captchaHtml = this.toCaptchaHtml(outcome.captchaImage);
        else await this.refreshCaptcha();
        this.errorMessage = outcome.message;
        return;
      case 'mfa':
        this.mfaToken = outcome.mfaToken ?? '';
        this.mfaCode = '';
        this.mfaError = '';
        this.mfaVisible = true;
        return;
      case 'activation':
        this.pendingMessage = outcome.message;
        this.pendingAccount = this.username || this.smsAccount || this.mailAccount;
        this.pendingChannel = outcome.channels?.[0] === 'sms' ? 'Sms' : 'Mail';
        return;
      default:
        this.errorMessage = outcome.message;
        this.message.error(this.errorMessage);
        if (this.abilities.captcha) await this.refreshCaptcha();
    }
  }

  async submitMfa() {
    if (!this.mfaCode) {
      this.mfaError = '请输入验证码';
      return;
    }
    this.mfaLoading = true;
    this.mfaError = '';
    try {
      const res = await this.api.user.mfaVerify({ mfaToken: this.mfaToken, code: this.mfaCode });
      if (res.data?.accessToken) {
        const result: LoginResult = {
          accessToken: res.data.accessToken,
          refreshToken: res.data.refreshToken,
          expireIn: res.data.expireIn,
        };
        await this.userService.afterLogin(result);
        this.mfaVisible = false;
        this.message.success('登录成功');
        await this.router.navigateByUrl(this.redirect());
        return;
      }
      this.mfaError = res.message || '验证码错误';
    } catch (error) {
      this.mfaError = this.errorText(error, '验证失败');
    } finally {
      this.mfaLoading = false;
    }
  }

  async resendActivation() {
    if (!this.pendingAccount) return;
    try {
      await this.api.user.sendActivateCode(this.pendingChannel, this.pendingAccount);
      this.message.success('激活信息已发送');
      this.pendingMessage = '激活信息已发送，请查收后完成激活';
    } catch (error) {
      this.message.error(this.errorText(error, '发送失败'));
    }
  }

  async sendLoginCode(category: 'mobile' | 'mail') {
    const isSms = category === 'mobile';
    const account = (isSms ? this.smsAccount : this.mailAccount).trim();
    if (!account) {
      this.message.warning(isSms ? '请输入手机号' : '请输入邮箱地址');
      return;
    }
    try {
      await this.api.user.sendCode({ channel: isSms ? 'Sms' : 'Mail', username: account, action: 'login' });
      this.message.success('验证码已发送');
      if (isSms) this.smsCountdown = 60;
      else this.mailCountdown = 60;
      const timer = setInterval(() => {
        if (isSms) this.smsCountdown -= 1;
        else this.mailCountdown -= 1;
        const remain = isSms ? this.smsCountdown : this.mailCountdown;
        if (remain <= 0) clearInterval(timer);
      }, 1000);
      this.timers.push(timer);
    } catch (error) {
      this.message.error(this.errorText(error, '发送失败'));
    }
  }

  oauthLogin(name: string) {
    const redirect = window.location.origin + this.redirect();
    window.location.href = `/Sso/Login/${encodeURIComponent(name)}?r=${encodeURIComponent(redirect)}`;
  }

  goForgotPassword() {
    void this.router.navigate(['/forgot-password']);
  }

  goRegister() {
    const queryParams: Record<string, string> = {};
    if (this.tenant.appId) queryParams['appId'] = this.tenant.appId;
    if (this.tenant.tenantCode) queryParams['tenant'] = this.tenant.tenantCode;
    void this.router.navigate(['/register'], {
      queryParams: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    });
  }

  private errorText(error: unknown, fallback: string): string {
    if (error instanceof Error && error.message) return error.message;
    return typeof error === 'string' && error ? error : fallback;
  }
}
