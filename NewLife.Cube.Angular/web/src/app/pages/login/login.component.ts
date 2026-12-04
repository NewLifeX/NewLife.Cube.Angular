import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';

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
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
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
import { extractCaptchaChallenge, extractMfaChallenge, resolveError } from '../../utils/http';
import { hasOAuthCallback, parseOAuthCallback } from '../../utils/oauth';

const MFA_TOKEN_KEY = 'cube.angular.mfaToken';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    FormsModule,
    NzCardModule,
    NzFormModule,
    NzInputModule,
    NzButtonModule,
    NzDividerModule,
    NzAlertModule,
    NzCheckboxModule,
    NzIconModule,
    NzModalModule,
    NzSelectModule,
    NzTabsModule
  ],
  template: `
    <div class="login-wrap" [style.background-image]="backgroundStyle">
      <nz-card class="login-card" [nzBordered]="false">
        <div class="auth-shell">
          <aside class="auth-brand">
            <div class="auth-brand-head">
              @if (appService.siteConfig()?.logo) {
                <img class="auth-logo" [src]="appService.siteConfig()!.logo" alt="" />
              } @else {
                <span class="auth-logo-fallback"></span>
              }
              <div>
                <h2 class="auth-brand-name">{{ appService.siteConfig()?.name || '魔方管理平台' }}</h2>
                <div class="auth-brand-sub">NewLife Cube · Angular 皮肤</div>
              </div>
            </div>
            <h1 class="auth-title">一套账号，管理所有业务</h1>
            <p class="auth-slogan">
              {{ appService.siteConfig()?.loginTip || '统一权限、多租户隔离与完整审计；登录后直达工作台，常用功能一屏可达。' }}
            </p>
            <ul class="auth-features">
              <li><span nz-icon nzType="safety-certificate"></span>角色 + 菜单 + 权限位三层校验，按钮级权限不渲染</li>
              <li><span nz-icon nzType="team"></span>多租户切换：一个账号可进入多个租户与系统管理后台</li>
              <li><span nz-icon nzType="global"></span>多语言词表：界面、菜单与字段随语言即时切换</li>
              <li><span nz-icon nzType="robot"></span>AI 助手与系统诊断，管理员可在工作台直接触发</li>
            </ul>
            <div class="auth-brand-foot">NewLife Cube · 第三代魔方皮肤</div>
          </aside>

          <section class="auth-panel">
            <div class="auth-panel-head">
              <div>
                <h2 class="auth-card-title">登录</h2>
                <p class="auth-card-sub">使用用户名、手机号或邮箱登录管理平台</p>
              </div>
              @if (languageOptions.length > 1 && !languageLocked) {
                <div class="login-language">
                  <span nz-icon nzType="global"></span>
                  <nz-select [ngModel]="appService.language()" (ngModelChange)="changeLanguage($event)" nzSize="small" style="width: 132px">
                    @for (lang of languageOptions; track lang.code) {
                      <nz-option [nzValue]="lang.code" [nzLabel]="lang.nativeName || lang.code"></nz-option>
                    }
                  </nz-select>
                </div>
              }
            </div>

        @if (pendingMessage) {
          <nz-alert nzType="warning" [nzMessage]="pendingMessage" nzShowIcon class="login-alert">
            <button nz-button nzType="link" nzSize="small" (click)="resendActivation()">重新发送</button>
            <button nz-button nzType="link" nzSize="small" (click)="goActivate()">去激活</button>
          </nz-alert>
        }
        @if (rateLimitCountdown > 0) {
          <nz-alert nzType="warning" [nzMessage]="rateLimitText" nzShowIcon class="login-alert"></nz-alert>
        }
        @if (errorMessage) {
          <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="login-alert"></nz-alert>
        }
        @if (abilities.mfaAvailable && !mfaVisible) {
          <nz-alert nzType="info" nzMessage="该账号已启用二步验证，登录后需输入动态码" nzShowIcon class="login-alert"></nz-alert>
        }

        @if (abilities.password || abilities.sms || abilities.mail) {
          <nz-tabs [nzSelectedIndex]="activeTab" (nzSelectedIndexChange)="activeTab = $event">
            @if (abilities.password) {
              <nz-tab nzTitle="密码登录">
                <form nz-form nzLayout="vertical" (ngSubmit)="handlePasswordLogin()">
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
                  <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="loading" [disabled]="rateLimitCountdown > 0">登录</button>
                </form>
              </nz-tab>
            }

            @if (abilities.sms) {
              <nz-tab nzTitle="手机验证码">
                <form nz-form nzLayout="vertical">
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
                <form nz-form nzLayout="vertical">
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
          </nz-tabs>
        }

        @if (oauthProviders.length) {
          <nz-divider nzText="第三方登录 / 单点登录"></nz-divider>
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
        } @else {
          <div class="sso-hint muted">
            <span nz-icon nzType="safety-certificate"></span>
            未配置单点登录，可使用账号密码登录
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
          </section>
        </div>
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
        <input nz-input [(ngModel)]="mfaCode" placeholder="6 位动态码 / 备用码" autocomplete="one-time-code"
          inputmode="numeric" maxlength="12" (keyup.enter)="submitMfa()" />
        <div class="mfa-actions">
          <button nz-button nzType="link" nzSize="small" (click)="cancelMfa()">返回重新登录</button>
        </div>
      </ng-container>
    </nz-modal>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .login-wrap {
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 100vh;
        padding: var(--sp-4);
        background-color: var(--bg-page);
        background-image: radial-gradient(1200px 520px at 12% -10%, rgba(22, 119, 255, 0.12), transparent 60%);
        background-size: cover;
        background-position: center;
      }
      .login-card {
        width: 100%;
        max-width: 1080px;
        border: 1px solid var(--border) !important;
        box-shadow: var(--shadow-pop);
        overflow: hidden;
      }
      .login-card .ant-card-body {
        padding: 0;
      }
      .auth-shell {
        display: grid;
        grid-template-columns: minmax(0, 1.05fr) minmax(380px, 0.95fr);
      }
      .auth-brand {
        display: flex;
        flex-direction: column;
        gap: var(--sp-4);
        padding: 44px 44px 32px;
        background: linear-gradient(150deg, rgba(22, 119, 255, 0.08), rgba(22, 119, 255, 0) 55%);
      }
      .auth-brand-head {
        display: flex;
        align-items: center;
        gap: var(--sp-3);
      }
      .auth-logo {
        width: 44px;
        height: 44px;
        object-fit: contain;
      }
      .auth-logo-fallback {
        width: 44px;
        height: 44px;
        border-radius: var(--radius-lg);
        background: linear-gradient(135deg, var(--brand), #36cfc9);
      }
      .auth-brand-name {
        margin: 0;
        font-size: 17px;
        font-weight: 600;
        line-height: 1.3;
        color: var(--text-1);
      }
      .auth-brand-sub {
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .auth-title {
        margin: var(--sp-4) 0 0;
        font-size: 30px;
        line-height: 1.3;
        font-weight: 600;
        letter-spacing: -0.01em;
        color: var(--text-1);
      }
      .auth-slogan {
        margin: 0;
        max-width: 460px;
        color: var(--text-2);
        font-size: 15px;
        line-height: 1.7;
      }
      .auth-features {
        display: grid;
        gap: var(--sp-3);
        margin: var(--sp-2) 0 0;
        padding: 0;
        list-style: none;
      }
      .auth-features li {
        display: flex;
        gap: 10px;
        align-items: flex-start;
        color: var(--text-2);
        font-size: 13px;
        line-height: 1.55;
      }
      .auth-features li span[nz-icon] {
        margin-top: 3px;
        width: 16px;
        color: var(--brand);
      }
      .auth-brand-foot {
        margin-top: auto;
        padding-top: var(--sp-5);
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .auth-panel {
        display: flex;
        flex-direction: column;
        padding: 36px 40px 28px;
        border-left: 1px solid var(--border);
        background: var(--bg-card);
      }
      .auth-panel-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--sp-2);
      }
      .auth-card-title {
        margin: 0 0 2px;
        font-size: 22px;
        font-weight: 600;
        color: var(--text-1);
      }
      .auth-card-sub {
        margin: 0 0 var(--sp-4);
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .login-language {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--text-3);
      }
      .login-alert {
        margin-bottom: 12px;
      }
      .auth-panel .ant-input,
      .auth-panel .ant-input-affix-wrapper {
        height: 40px;
        font-size: var(--fs-body);
      }
      .auth-panel .ant-input-affix-wrapper > .ant-input {
        height: auto;
      }
      .auth-panel .ant-btn-lg {
        height: 40px;
      }
      @media (max-width: 900px) {
        .auth-shell {
          grid-template-columns: 1fr;
        }
        .auth-brand {
          display: none;
        }
        .auth-panel {
          border-left: 0;
          padding: 28px 24px;
        }
        .login-wrap {
          padding: var(--sp-2);
        }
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
      .mfa-actions {
        margin-top: var(--sp-2);
        text-align: right;
      }
      .sso-hint {
        display: flex;
        align-items: center;
        gap: var(--sp-1);
        justify-content: center;
        margin-top: var(--sp-3);
        font-size: var(--fs-caption);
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
  rateLimitCountdown = 0;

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

    // 单点登录 / OAuth 回跳：令牌优先于已有会话，失败进入回跳注册
    if (await this.handleOAuthCallback()) return;

    if (this.api.api.tokenManager.getToken()) {
      await this.router.navigateByUrl(this.redirect());
      return;
    }

    // MFA 令牌存 sessionStorage：刷新页面仍能继续二步验证
    const savedMfa = this.readMfaToken();
    if (savedMfa) {
      this.mfaToken = savedMfa;
      this.mfaVisible = true;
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

  get languageOptions() {
    const list = this.appService.siteConfig()?.language?.options ?? [];
    return list.length
      ? list.map((item) => ({ code: item.name, nativeName: item.nativeName || item.name }))
      : this.appService.i18n.options().map((item) => ({ code: item.code, nativeName: item.nativeName }));
  }

  get languageLocked(): boolean {
    return this.appService.siteConfig()?.language?.locked === true;
  }

  changeLanguage(language: string) {
    this.appService.setLanguage(language);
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
      this.handleLoginFailure(error, '登录失败');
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
      this.handleLoginFailure(error, '登录失败');
    } finally {
      this.codeLoading = false;
      this.mailLoading = false;
    }
  }

  /**
   * 登录异常分流：MFA（code=-7）/ 限流（429）/ 其它业务错误。
   *
   * 共享包把非 0 业务码统一抛 ApiError，MFA 拦截因此落在 catch 分支；
   * 不在这里识别的话，二步验证弹窗永远不可达。
   */
  private handleLoginFailure(error: unknown, fallback: string) {
    const mfaToken = extractMfaChallenge(error);
    if (mfaToken) {
      this.mfaToken = mfaToken;
      this.mfaCode = '';
      this.mfaError = '';
      this.mfaVisible = true;
      this.writeMfaToken(mfaToken);
      this.errorMessage = '';
      return;
    }
    const captcha = extractCaptchaChallenge(error);
    if (captcha) {
      this.abilities = { ...this.abilities, captcha: true };
      if (captcha.captchaId) this.captchaId = captcha.captchaId;
      if (captcha.image) this.captchaHtml = this.toCaptchaHtml(captcha.image);
      else void this.refreshCaptcha();
      this.errorMessage = captcha.message || '请输入图形验证码';
      return;
    }
    const resolved = resolveError(error);
    this.errorMessage = resolved.message || fallback;
    if (resolved.kind === 'rate-limit') {
      this.startRateLimit(resolved.retryAfter || 60);
    }
    this.message.error(this.errorMessage);
  }

  /** 限流倒计时：禁用登录按钮并显示剩余秒数 */
  private startRateLimit(seconds: number) {
    this.rateLimitCountdown = Math.max(1, seconds);
    const timer = setInterval(() => {
      this.rateLimitCountdown -= 1;
      if (this.rateLimitCountdown <= 0) clearInterval(timer);
    }, 1000);
    this.timers.push(timer);
  }

  get rateLimitText(): string {
    return this.rateLimitCountdown > 0 ? `尝试次数过多，请 ${this.rateLimitCountdown} 秒后重试` : '';
  }

  private readMfaToken(): string {
    try {
      const value = sessionStorage.getItem(MFA_TOKEN_KEY) ?? '';
      if (value && Date.now() - Number(sessionStorage.getItem(MFA_TOKEN_KEY + '.at') ?? 0) > 10 * 60_000) {
        sessionStorage.removeItem(MFA_TOKEN_KEY);
        return '';
      }
      return value;
    } catch {
      return '';
    }
  }

  private writeMfaToken(token: string) {
    try {
      sessionStorage.setItem(MFA_TOKEN_KEY, token);
      sessionStorage.setItem(MFA_TOKEN_KEY + '.at', String(Date.now()));
    } catch {
      /* 隐私模式忽略 */
    }
  }

  private clearMfaToken() {
    try {
      sessionStorage.removeItem(MFA_TOKEN_KEY);
      sessionStorage.removeItem(MFA_TOKEN_KEY + '.at');
    } catch {
      /* 隐私模式忽略 */
    }
  }

  cancelMfa() {
    this.mfaVisible = false;
    this.mfaError = '';
    this.clearMfaToken();
  }

  /** 单点登录 / OAuth 回跳处理；返回 true 表示已接管导航 */
  private async handleOAuthCallback(): Promise<boolean> {
    if (typeof window === 'undefined' || !hasOAuthCallback(window.location.href)) return false;
    const callback = parseOAuthCallback(window.location.href);
    history.replaceState(null, '', callback.cleanUrl || '/login');
    if (callback.error) {
      this.errorMessage = callback.errorDescription || `单点登录失败：${callback.error}`;
      return false;
    }
    if (callback.oauthToken) {
      void this.router.navigate(['/oauth/register'], { queryParams: { token: callback.oauthToken } });
      return true;
    }
    if (callback.accessToken) {
      this.userService.saveToken({ accessToken: callback.accessToken });
      await this.userService.afterLogin({ accessToken: callback.accessToken });
      this.message.success('登录成功');
      await this.router.navigateByUrl(this.redirect());
      return true;
    }
    return false;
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
        if (this.mfaToken) this.writeMfaToken(this.mfaToken);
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
        this.clearMfaToken();
        this.message.success('登录成功');
        await this.router.navigateByUrl(this.redirect());
        return;
      }
      this.mfaError = res.message || '验证码错误';
    } catch (error) {
      const resolved = resolveError(error);
      this.mfaError = resolved.message || '验证失败';
      if (/expired|过期|失效/i.test(this.mfaError)) {
        this.clearMfaToken();
        this.mfaVisible = false;
      }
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

  goActivate() {
    const queryParams: Record<string, string> = {};
    if (this.pendingAccount) queryParams['account'] = this.pendingAccount;
    if (this.pendingChannel) queryParams['channel'] = this.pendingChannel;
    void this.router.navigate(['/activate'], { queryParams: Object.keys(queryParams).length ? queryParams : undefined });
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

