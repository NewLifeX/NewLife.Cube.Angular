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
import type { LoginConfig, LoginResult, OAuthProvider, TenantOption } from '@newlifex/cube';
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
import { TranslatePipe } from '../../utils/translate.pipe';
import { translate } from '../../utils/i18n';
import { getRememberLogin, setRememberLogin } from '../../utils/token-refresh';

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
    NzTabsModule,
    TranslatePipe,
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
                <h2 class="auth-brand-name">{{ appService.siteConfig()?.name || ('app.name' | t) }}</h2>
                <div class="auth-brand-sub">{{ 'login.brandSub' | t }}</div>
              </div>
            </div>
            <h1 class="auth-title">{{ 'login.tagline' | t }}</h1>
            <p class="auth-slogan">
              {{ appService.siteConfig()?.loginTip || ('login.tip' | t) }}
            </p>
            <ul class="auth-features">
              <li><span nz-icon nzType="safety-certificate"></span>{{ 'login.featurePermission' | t }}</li>
              <li><span nz-icon nzType="team"></span>{{ 'login.featureTenant' | t }}</li>
              <li><span nz-icon nzType="global"></span>{{ 'login.featureLanguage' | t }}</li>
              <li><span nz-icon nzType="robot"></span>{{ 'login.featureAi' | t }}</li>
            </ul>
            <div class="auth-brand-foot">{{ 'login.brandFoot' | t }}</div>
          </aside>

          <section class="auth-panel">
            <div class="auth-panel-head">
              <div>
                <h2 class="auth-card-title">{{ 'login.title' | t }}</h2>
                <p class="auth-card-sub">{{ 'login.subtitle' | t }}</p>
              </div>
              @if (languageOptions.length > 1 && !languageLocked) {
                <div class="login-language">
                  <span nz-icon nzType="global"></span>
                  <nz-select data-testid="login-language" [ngModel]="appService.language()" (ngModelChange)="changeLanguage($event)" nzSize="small" style="width: 132px">
                    @for (lang of languageOptions; track lang.code) {
                      <nz-option [nzValue]="lang.code" [nzLabel]="lang.nativeName || lang.code"></nz-option>
                    }
                  </nz-select>
                </div>
              }
            </div>

        @if (showTenantBanner) {
          <div class="tenant-context" data-testid="login-tenant-context">
            <span class="tenant-context-text">{{ loginTenantTip }}</span>
            @if (showTenantSwitch) {
              <nz-select
                class="tenant-context-switch"
                data-testid="login-tenant-switch"
                [ngModel]="currentTenantId"
                (ngModelChange)="switchLoginTenant($event)"
                nzSize="small"
              >
                @for (item of tenantOptions; track item.id) {
                  <nz-option [nzValue]="item.id" [nzLabel]="item.name || item.code || ('#' + item.id)"></nz-option>
                }
              </nz-select>
            }
          </div>
        }

        @if (pendingMessage) {
          <nz-alert nzType="warning" [nzMessage]="pendingMessage" nzShowIcon class="login-alert">
            <button nz-button nzType="link" nzSize="small" (click)="resendActivation()">{{ 'auth.resend' | t }}</button>
            <button nz-button nzType="link" nzSize="small" (click)="goActivate()">{{ 'login.activateNow' | t }}</button>
          </nz-alert>
        }
        @if (rateLimitCountdown > 0) {
          <nz-alert nzType="warning" [nzMessage]="rateLimitText" nzShowIcon class="login-alert"></nz-alert>
        }
        @if (errorMessage) {
          <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="login-alert"></nz-alert>
        }
        @if (abilities.mfaAvailable && !mfaVisible) {
          <nz-alert nzType="info" [nzMessage]="'login.mfaAlert' | t" nzShowIcon class="login-alert"></nz-alert>
        }

        @if (abilities.password || abilities.sms || abilities.mail) {
          <nz-tabs [nzSelectedIndex]="activeTab" (nzSelectedIndexChange)="activeTab = $event">
            @if (abilities.password) {
              <nz-tab [nzTitle]="'login.tabPassword' | t">
                <form nz-form nzLayout="vertical" (ngSubmit)="handlePasswordLogin()">
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">{{ 'common.username' | t }}</nz-form-label>
                    <nz-form-control>
                      <input nz-input [(ngModel)]="username" name="username" [placeholder]="'login.usernamePlaceholder' | t" autocomplete="username" />
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">{{ 'common.password' | t }}</nz-form-label>
                    <nz-form-control>
                      <input nz-input type="password" [(ngModel)]="password" name="password" [placeholder]="'login.passwordPlaceholder' | t" autocomplete="current-password" />
                    </nz-form-control>
                  </nz-form-item>
                  @if (abilities.captcha) {
                    <nz-form-item>
                      <nz-form-label [nzNoColon]="true">{{ 'common.code' | t }}</nz-form-label>
                      <nz-form-control>
                        <div class="captcha-row">
                          <input nz-input [(ngModel)]="captchaCode" name="captchaCode" [placeholder]="'login.captchaPlaceholder' | t" class="captcha-input" />
                          <span class="captcha-image" [title]="'login.clickRefresh' | t" (click)="refreshCaptcha()" [innerHTML]="captchaHtml"></span>
                        </div>
                      </nz-form-control>
                    </nz-form-item>
                  }
                  <!-- 多租户：有登录页租户下拉时不再重复显示手填框 -->
                  @if (abilities.enableTenant && !showTenantSwitch) {
                    <nz-form-item>
                      <nz-form-label [nzNoColon]="true">{{ 'login.tenant' | t }}</nz-form-label>
                      <nz-form-control>
                        <input nz-input [(ngModel)]="tenantCode" name="tenantCode" [placeholder]="'login.tenantPlaceholder' | t" />
                      </nz-form-control>
                    </nz-form-item>
                  }
                  <nz-form-item>
                    <label nz-checkbox [ngModel]="remember" (ngModelChange)="onRememberChange($event)" name="remember">{{ 'auth.remember' | t }}</label>
                  </nz-form-item>
                  <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="loading" [disabled]="rateLimitCountdown > 0">{{ 'login.title' | t }}</button>
                </form>
              </nz-tab>
            }

            @if (abilities.sms) {
              <nz-tab [nzTitle]="'login.tabSms' | t">
                <form nz-form nzLayout="vertical">
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">{{ 'common.phone' | t }}</nz-form-label>
                    <nz-form-control>
                      <input nz-input [(ngModel)]="smsAccount" name="smsAccount" [placeholder]="'login.phonePlaceholder' | t" />
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">{{ 'common.code' | t }}</nz-form-label>
                    <nz-form-control>
                      <div class="captcha-row">
                        <input nz-input [(ngModel)]="smsCode" name="smsCode" [placeholder]="'login.captchaPlaceholder' | t" class="captcha-input" />
                        <button nz-button type="button" [disabled]="smsCountdown > 0" (click)="sendLoginCode('mobile')">
                          {{ smsCountdown > 0 ? ('login.resendIn' | t: smsCountdown) : ('common.getCode' | t) }}
                        </button>
                      </div>
                    </nz-form-control>
                  </nz-form-item>
                  <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="codeLoading" (click)="handleCodeLogin('mobile')">{{ 'login.title' | t }}</button>
                </form>
              </nz-tab>
            }

            @if (abilities.mail) {
              <nz-tab [nzTitle]="'login.tabMail' | t">
                <form nz-form nzLayout="vertical">
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">{{ 'common.email' | t }}</nz-form-label>
                    <nz-form-control>
                      <input nz-input [(ngModel)]="mailAccount" name="mailAccount" [placeholder]="'login.mailPlaceholder' | t" />
                    </nz-form-control>
                  </nz-form-item>
                  <nz-form-item>
                    <nz-form-label [nzNoColon]="true">{{ 'common.code' | t }}</nz-form-label>
                    <nz-form-control>
                      <div class="captcha-row">
                        <input nz-input [(ngModel)]="mailCode" name="mailCode" [placeholder]="'login.captchaPlaceholder' | t" class="captcha-input" />
                        <button nz-button type="button" [disabled]="mailCountdown > 0" (click)="sendLoginCode('mail')">
                          {{ mailCountdown > 0 ? ('login.resendIn' | t: mailCountdown) : ('common.getCode' | t) }}
                        </button>
                      </div>
                    </nz-form-control>
                  </nz-form-item>
                  <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="mailLoading" (click)="handleCodeLogin('mail')">{{ 'login.title' | t }}</button>
                </form>
              </nz-tab>
            }
          </nz-tabs>
        }

        @if (oauthProviders.length) {
          <nz-divider [nzText]="'login.thirdParty' | t"></nz-divider>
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
            <span nz-icon nzType="safety-certificate"></span>{{ 'login.ssoUnconfigured' | t }}</div>
        }

        @if (abilities.registerEnabled) {
          <div class="login-link">{{ 'login.noAccount' | t }}<button nz-button nzType="link" nzSize="small" (click)="goRegister()">{{ 'login.registerNow' | t }}</button>
          </div>
        }
        @if (abilities.forgotEnabled) {
          <div class="login-link">
            <button nz-button nzType="link" nzSize="small" (click)="goForgotPassword()">{{ 'login.forgot' | t }}</button>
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
      [nzTitle]="'auth.mfaTitle' | t"
      [nzOkLoading]="mfaLoading"
      (nzOnOk)="submitMfa()"
      [nzMaskClosable]="false"
      [nzWidth]="440">
      <ng-container *nzModalContent>
        @if (mfaError) {
          <nz-alert nzType="error" [nzMessage]="mfaError" nzShowIcon class="login-alert"></nz-alert>
        }
        <p class="mfa-tip">{{ 'auth.mfaHint' | t }}</p>
        <input nz-input [(ngModel)]="mfaCode" [placeholder]="'login.mfaPlaceholder' | t" autocomplete="one-time-code"
          inputmode="numeric" maxlength="12" (keyup.enter)="submitMfa()" />
        <div class="mfa-actions">
          <button nz-button nzType="link" nzSize="small" (click)="cancelMfa()">{{ 'login.mfaBack' | t }}</button>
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
      .tenant-context {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
        padding: 8px 10px;
        border-radius: var(--radius-sm);
        background: var(--bg-fill-2);
        color: var(--text-2);
        line-height: 1.6;
      }
      .tenant-context-text {
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .tenant-context-switch {
        flex: 0 0 160px;
        max-width: 100%;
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

  /** 登录配置（/Auth/LoginConfig），用于租户提示等 */
  loginConfig: LoginConfig | null = null;

  /** 登录页切换下拉选中的租户编号 */
  selectedTenantId: number | null = null;

  /** 登录页可切换的租户 */
  get tenantOptions(): TenantOption[] {
    return this.loginConfig?.tenants ?? [];
  }

  /** 是否显示登录页租户切换下拉 */
  get showTenantSwitch(): boolean {
    return this.loginConfig?.loginTenantSwitch === true && this.tenantOptions.length > 0;
  }

  /** 当前租户编号：优先选中项，其次按后端回传编码反查 */
  get currentTenantId(): number | null {
    if (this.selectedTenantId != null) return this.selectedTenantId;
    const code = this.loginConfig?.code;
    if (!code) return null;
    const hit = this.tenantOptions.find((item) => item.code === code);
    return hit?.id ?? null;
  }

  /** 当前租户展示名称，缺失时回退编号/编码 */
  get currentTenantName(): string {
    const cfg = this.loginConfig;
    if (cfg?.tenantName) return cfg.tenantName;
    const hit = this.tenantOptions.find((item) => item.id === this.currentTenantId);
    return hit?.name || hit?.code || cfg?.code || '';
  }

  /** 是否显示登录前租户上下文 */
  get showTenantBanner(): boolean {
    return this.loginConfig?.loginShowTenant === true && !!this.currentTenantName;
  }

  /** 正在登录的租户提示；后端 loginShowTenant 且解析到租户时非空 */
  get loginTenantTip(): string {
    if (!this.showTenantBanner) return '';
    return translate('login.signingIn', this.appService.language(), this.currentTenantName);
  }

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
  /** 触发 MFA 的密码登录是否勾选了记住我、账号是什么 */
  private mfaRemember = false;
  private mfaUsername = '';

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

  /** 取词（登录页提示与校验消息） */
  private t(key: string, ...args: unknown[]): string {
    return this.appService.t(key, ...args);
  }

  async ngOnInit() {
    this.tenant = resolveRegisterTenant(this.route.snapshot.queryParams as Record<string, unknown>);
    if (this.tenant.tenantCode) this.tenantCode = this.tenant.tenantCode;
    this.remember = getRememberLogin();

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
      this.readMfaContext();
    }

    await this.loadLoginContext(this.tenant.tenantCode || undefined);
  }

  /** 读取登录配置与站点品牌；非法租户给出明确提示，不静默落到别的租户 */
  private async loadLoginContext(tenant?: string) {
    await this.appService.fetchSiteConfig(tenant);
    this.refreshBranding();
    try {
      const res = await this.api.user.getLoginConfig(tenant);
      const config: LoginConfig | null = res.data ?? null;
      if (!config) throw new Error(res.message || this.t('list.configLoadFailed'));
      await this.applyLoginConfig(config);
      if (config.code && !this.tenantCode) this.tenantCode = config.code;
    } catch (error) {
      this.loginConfig = null;
      this.errorMessage = resolveError(error).message || this.t('list.configLoadFailed');
    }
  }

  /** 应用登录能力、OAuth 与租户上下文 */
  private async applyLoginConfig(config: LoginConfig) {
    this.loginConfig = config;
    this.abilities = resolveLoginAbilities(config);
    this.oauthProviders = config.oauth ?? [];
    if (config.code) {
      const hit = (config.tenants ?? []).find((item) => item.code === config.code);
      if (hit) this.selectedTenantId = hit.id;
    }
    if (this.abilities.captcha) await this.refreshCaptcha();
    else {
      this.captchaId = '';
      this.captchaHtml = null;
      this.captchaCode = '';
    }
  }

  /** 品牌名/Logo/版权/背景随站点配置（含租户）刷新 */
  private refreshBranding() {
    const site = this.appService.siteConfig();
    this.copyrightHtml = site?.copyright ? this.sanitizer.bypassSecurityTrustHtml(site.copyright) : null;
    this.backgroundStyle = site?.loginBackground ? `url(${site.loginBackground})` : '';
  }

  /**
   * 切换登录页租户：只重新拉取配置与站点品牌，不改变登录态；
   * 失败时保留原租户配置与页面。
   *
   * @param tenantId 租户编号
   */
  async switchLoginTenant(tenantId: number) {
    if (tenantId == null || tenantId === this.currentTenantId) return;
    const target = this.tenantOptions.find((item) => item.id === tenantId);
    if (!target) return;
    const key = target.code || String(tenantId);
    const previous = {
      config: this.loginConfig,
      abilities: this.abilities,
      oauth: this.oauthProviders,
      tenantCode: this.tenantCode,
      selected: this.selectedTenantId,
    };
    this.selectedTenantId = tenantId;
    this.errorMessage = '';
    try {
      const res = await this.api.user.getLoginConfig(key);
      const config: LoginConfig | null = res.data ?? null;
      if (!config) throw new Error(res.message || this.t('list.configLoadFailed'));
      await this.appService.fetchSiteConfig(key);
      this.tenantCode = config.code || key;
      await this.applyLoginConfig(config);
      this.refreshBranding();
    } catch (error) {
      this.loginConfig = previous.config;
      this.abilities = previous.abilities;
      this.oauthProviders = previous.oauth;
      this.tenantCode = previous.tenantCode;
      this.selectedTenantId = previous.selected;
      this.errorMessage = resolveError(error).message || this.t('list.configLoadFailed');
      this.message.error(this.errorMessage);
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
    this.appService.setLanguage(language, this.tenantCode || undefined);
  }

  /** 记住我偏好写入本地；取消勾选立即撤销刷新资格 */
  onRememberChange(remember: boolean) {
    this.remember = remember;
    setRememberLogin(remember);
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
      return this.sanitizer.bypassSecurityTrustHtml(`<img src="${image}" alt="${this.t('common.code')}" />`);
    }
    return this.sanitizer.bypassSecurityTrustHtml(image);
  }

  async handlePasswordLogin() {
    this.errorMessage = '';
    if (!this.username || !this.password) {
      this.message.warning(this.t('login.errCredentials'));
      return;
    }
    if (this.abilities.captcha && !this.captchaCode) {
      this.message.warning(this.t('login.errCaptcha'));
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
      this.handleLoginFailure(error, this.t('login.errLoginFailed'));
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
      this.message.warning(this.t(category === 'mobile' ? 'login.errPhoneRequired' : 'login.errMailRequired'));
      return;
    }
    if (!code) {
      this.message.warning(this.t('login.errCaptcha'));
      return;
    }
    if (category === 'mobile') this.codeLoading = true;
    else this.mailLoading = true;
    try {
      if (this.abilities.enableTenant) saveTenant(this.tenantCode.trim());
      const res = await this.userService.loginByCode(account, code, category);
      await this.handleLoginResult(res);
    } catch (error) {
      this.handleLoginFailure(error, this.t('login.errLoginFailed'));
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
      this.mfaRemember = this.remember;
      this.mfaUsername = this.username;
      this.mfaCode = '';
      this.mfaError = '';
      this.mfaVisible = true;
      this.writeMfaToken(mfaToken);
      this.writeMfaContext();
      this.errorMessage = '';
      return;
    }
    const captcha = extractCaptchaChallenge(error);
    if (captcha) {
      this.abilities = { ...this.abilities, captcha: true };
      if (captcha.captchaId) this.captchaId = captcha.captchaId;
      if (captcha.image) this.captchaHtml = this.toCaptchaHtml(captcha.image);
      else void this.refreshCaptcha();
      this.errorMessage = captcha.message || this.t('login.errCaptchaImage');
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
    return this.rateLimitCountdown > 0 ? this.t('auth.rateLimited', this.rateLimitCountdown) : '';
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

  /** 记住触发 MFA 的账号与记住我选择，刷新页面仍可完成续期资格判定 */
  private writeMfaContext() {
    try {
      sessionStorage.setItem(
        MFA_TOKEN_KEY + '.ctx',
        JSON.stringify({ remember: this.mfaRemember, username: this.mfaUsername }),
      );
    } catch {
      /* 隐私模式忽略 */
    }
  }

  /** 恢复 MFA 上下文 */
  private readMfaContext() {
    try {
      const raw = sessionStorage.getItem(MFA_TOKEN_KEY + '.ctx');
      if (!raw) return;
      const value = JSON.parse(raw) as { remember?: boolean; username?: string };
      this.mfaRemember = value.remember === true;
      this.mfaUsername = typeof value.username === 'string' ? value.username : '';
    } catch {
      /* 隐私模式或坏数据忽略 */
    }
  }

  private clearMfaToken() {
    try {
      sessionStorage.removeItem(MFA_TOKEN_KEY);
      sessionStorage.removeItem(MFA_TOKEN_KEY + '.at');
      sessionStorage.removeItem(MFA_TOKEN_KEY + '.ctx');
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
      this.errorMessage = callback.errorDescription || this.t('login.errSsoFailed', callback.error);
      return false;
    }
    if (callback.oauthToken) {
      void this.router.navigate(['/oauth/register'], { queryParams: { token: callback.oauthToken } });
      return true;
    }
    if (callback.accessToken) {
      await this.userService.afterLogin(
        { accessToken: callback.accessToken, refreshToken: callback.refreshToken || undefined },
        { remember: !!callback.refreshToken, username: callback.userName || undefined },
      );
      this.message.success(this.t('login.msgSuccess'));
      await this.router.navigateByUrl(this.redirect());
      return true;
    }
    return false;
  }

  private async handleLoginResult(res: { code?: number; message?: string | null; data?: unknown }) {
    const outcome = resolveLoginOutcome(res, this.appService.language());
    switch (outcome.kind) {
      case 'success':
        this.message.success(outcome.message || this.t('login.msgSuccess'));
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
      this.mfaError = this.t('login.errCaptcha');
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
        await this.userService.afterLogin(result, {
          remember: this.mfaRemember,
          username: this.mfaUsername || this.username,
        });
        this.mfaVisible = false;
        this.clearMfaToken();
        this.message.success(this.t('login.msgSuccess'));
        await this.router.navigateByUrl(this.redirect());
        return;
      }
      this.mfaError = res.message || this.t('login.msgCodeWrong');
    } catch (error) {
      const resolved = resolveError(error);
      this.mfaError = resolved.message || this.t('login.msgVerifyFailed');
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
      this.message.success(this.t('login.msgActivationSent'));
      this.pendingMessage = this.t('login.msgActivationSentHint');
    } catch (error) {
      this.message.error(this.errorText(error, this.t('common.sendFailed')));
    }
  }

  async sendLoginCode(category: 'mobile' | 'mail') {
    const isSms = category === 'mobile';
    const account = (isSms ? this.smsAccount : this.mailAccount).trim();
    if (!account) {
      this.message.warning(this.t(isSms ? 'login.errPhoneRequired' : 'login.errMailRequired'));
      return;
    }
    try {
      await this.api.user.sendCode({ channel: isSms ? 'Sms' : 'Mail', username: account, action: 'login' });
      this.message.success(this.t('login.msgCodeSent'));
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
      this.message.error(this.errorText(error, this.t('common.sendFailed')));
    }
  }

  oauthLogin(name: string) {
    const redirect = window.location.origin + this.redirect();
    window.location.href = `/Sso/Login/${encodeURIComponent(name)}?source=front-end&redirect_uri=${encodeURIComponent(redirect)}`;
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
