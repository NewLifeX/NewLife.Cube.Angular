import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzAvatarModule } from 'ng-zorro-antd/avatar';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzResultModule } from 'ng-zorro-antd/result';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import type { AuthCategory, OAuthPendingInfo } from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { AppService } from '../../services/app.service';
import { resolveError } from '../../utils/http';
import { OAUTH_CATEGORY, parseOAuthCallback } from '../../utils/oauth';
import { buildRegisterPayload, getRegisterErrorMessage, resolveRegisterTenant, validateRegister, type RegisterFormErrors, type RegisterFormInput } from '../../utils/register';
import { TranslatePipe } from '../../utils/translate.pipe';

/**
 * OAuth / SSO 回跳注册页（A-06）。
 *
 * 路由 `/oauth/register` 必须放在布局 `**` 之前。流程：
 * 1. 从查询串或片段取 `token` / `oauth_token`；
 * 2. `GET /Auth/OAuthPendingInfo?token=` 预填用户名/邮箱/手机；
 * 3. 提交 `POST /Auth/Register`，`category=oauth` + `oauthToken`；
 * 4. 成功回登录页；失败保留表单并展示原因。
 */
@Component({
  selector: 'app-oauth-register',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzAvatarModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzInputModule,
    NzResultModule,
    NzSpinModule,
    NzTagModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="oauth-wrap">
      <nz-card class="oauth-card" [nzBordered]="false">
        <div class="oauth-head">
          @if (pending?.avatar) {
            <nz-avatar [nzSrc]="pending!.avatar" [nzSize]="56"></nz-avatar>
          } @else {
            <nz-avatar [nzText]="providerInitial" [nzSize]="56"></nz-avatar>
          }
          <h2>{{ 'oauth.title' | t }}</h2>
          <p class="muted">
            @if (pending?.provider) {
              {{ 'oauth.from' | t: pending!.provider }}
            } @else {
              {{ 'auth.oauthBindHint' | t }}
            }
          </p>
        </div>

        @if (loading) {
          <nz-spin [nzTip]="'oauth.loading' | t" style="display: block; padding: 40px 0"></nz-spin>
        } @else if (fatal) {
          <nz-result nzStatus="error" [nzTitle]="'oauth.failedTitle' | t" [nzSubTitle]="fatal">
            <div nz-result-extra>
              <a nz-button nzType="primary" routerLink="/login">{{ 'register.backLogin' | t }}</a>
            </div>
          </nz-result>
        } @else {
          @if (errorMessage) {
            <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="oauth-alert"></nz-alert>
          }

          <form nz-form nzLayout="vertical" (ngSubmit)="submit()">
            <nz-form-item>
              <nz-form-label [nzNoColon]="true">{{ 'common.username' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="form.username" name="username" [placeholder]="'login.usernamePlaceholder' | t" autocomplete="username" />
                @if (errors.username) {
                  <div class="field-error">{{ errors.username }}</div>
                }
              </nz-form-control>
            </nz-form-item>

            @if (form.email) {
              <nz-form-item>
                <nz-form-label [nzNoColon]="true">{{ 'common.email' | t }}</nz-form-label>
                <nz-form-control>
                  <div class="verified-row">
                    <input nz-input [ngModel]="form.email" name="email" readonly />
                    <nz-tag nzColor="success">{{ 'common.verified' | t }}</nz-tag>
                  </div>
                </nz-form-control>
              </nz-form-item>
            }

            @if (form.mobile) {
              <nz-form-item>
                <nz-form-label [nzNoColon]="true">{{ 'common.phone' | t }}</nz-form-label>
                <nz-form-control>
                  <div class="verified-row">
                    <input nz-input [ngModel]="form.mobile" name="mobile" readonly />
                    <nz-tag nzColor="success">{{ 'common.verified' | t }}</nz-tag>
                  </div>
                </nz-form-control>
              </nz-form-item>
            }

            <nz-form-item>
              <nz-form-label [nzNoColon]="true">{{ 'oauth.setPassword' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input type="password" [(ngModel)]="form.password" name="password" [placeholder]="'login.passwordPlaceholder' | t" autocomplete="new-password" />
                @if (errors.password) {
                  <div class="field-error">{{ errors.password }}</div>
                }
                @if (passwordHint) {
                  <div class="field-hint">{{ passwordHint }}</div>
                }
              </nz-form-control>
            </nz-form-item>

            <nz-form-item>
              <nz-form-label [nzNoColon]="true">{{ 'common.confirmPassword' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input type="password" [(ngModel)]="form.confirmPassword" name="confirmPassword" [placeholder]="'register.confirmPlaceholder' | t" autocomplete="new-password" />
                @if (errors.confirmPassword) {
                  <div class="field-error">{{ errors.confirmPassword }}</div>
                }
              </nz-form-control>
            </nz-form-item>

            <button nz-button nzType="primary" nzBlock nzSize="large" [nzLoading]="submitting">{{ 'oauth.submit' | t }}</button>
            <div class="oauth-links">
              <a routerLink="/login">{{ 'oauth.hasAccount' | t }}</a>
            </div>
          </form>
        }
      </nz-card>
    </div>
  `,
  styles: [
    `
      .oauth-wrap {
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        padding: var(--sp-4);
        background: var(--bg-page);
      }
      .oauth-card {
        width: 480px;
        max-width: 100%;
      }
      .oauth-head {
        text-align: center;
        margin-bottom: var(--sp-4);
      }
      .oauth-head h2 {
        margin: var(--sp-2) 0 var(--sp-1);
        font-size: var(--fs-page-title);
      }
      .oauth-head p {
        margin: 0;
        font-size: var(--fs-caption);
      }
      .oauth-alert {
        margin-bottom: var(--sp-3);
      }
      .field-error {
        margin-top: var(--sp-1);
        font-size: var(--fs-caption);
        color: var(--danger);
      }
      .field-hint {
        margin-top: var(--sp-1);
        font-size: var(--fs-caption);
        color: var(--text-3);
      }
      .verified-row {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
      }
      .oauth-links {
        margin-top: var(--sp-3);
        text-align: center;
        font-size: var(--fs-caption);
      }
    `,
  ],
})
export class OAuthRegisterComponent implements OnInit {
  loading = true;
  submitting = false;
  fatal = '';
  errorMessage = '';
  pending: OAuthPendingInfo | null = null;
  passwordHint = '';

  form: RegisterFormInput = {
    username: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    code: '',
    captchaCode: '',
  };
  errors: RegisterFormErrors = {};

  private token = '';
  private tenant: { appId?: string; tenantCode?: string } = {};

  constructor(
    public appService: AppService,
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    private message: NzMessageService,
  ) {}

  get providerInitial(): string {
    return (this.pending?.provider || 'O').charAt(0).toUpperCase();
  }

  async ngOnInit() {
    void this.appService.fetchSiteConfig();
    this.tenant = resolveRegisterTenant(this.route.snapshot.queryParams as Record<string, unknown>);
    const query = new URLSearchParams(this.route.snapshot.queryParams as Record<string, string>).toString();
    const parsed = parseOAuthCallback(`?${query}${typeof window !== 'undefined' ? window.location.hash : ''}`);
    this.token = parsed.oauthToken || String(this.route.snapshot.queryParams['token'] ?? '');
    if (parsed.error) {
      this.fatal = parsed.errorDescription || this.appService.t('oauth.authFailed', parsed.error);
      this.loading = false;
      return;
    }
    if (!this.token) {
      this.fatal = this.appService.t('oauth.missingToken');
      this.loading = false;
      return;
    }
    try {
      const res = await this.api.user.getOAuthPendingInfo(this.token);
      this.pending = res.data ?? null;
      this.form.username = this.pending?.username ?? '';
      this.form.email = this.pending?.email ?? '';
      this.form.mobile = this.pending?.mobile ?? '';
      if (this.form.email) this.form.mobile = this.form.mobile;
    } catch (error) {
      this.fatal = resolveError(error).message || this.appService.t('oauth.expired');
    } finally {
      this.loading = false;
    }
  }

  async submit() {
    if (this.submitting) return;
    const result = validateRegister(this.form, null, 'password', {}, this.appService.language());
    this.errors = result.errors;
    if (!result.valid) return;

    this.submitting = true;
    this.errorMessage = '';
    try {
      const payload = buildRegisterPayload(this.form, 'password', {
        appId: this.tenant.appId,
        tenantCode: this.tenant.tenantCode,
      });
      await this.api.user.register({ ...payload, category: OAUTH_CATEGORY as AuthCategory, oauthToken: this.token });
      this.message.success(this.appService.t('oauth.msgSuccess'));
      void this.router.navigate(['/login']);
    } catch (error) {
      this.errorMessage = getRegisterErrorMessage(error);
      const resolved = resolveError(error);
      if (resolved.fieldErrors.length) {
        for (const item of resolved.fieldErrors) {
          const key = (item.field ?? '').toLowerCase();
          if (key in this.errors) (this.errors as Record<string, string>)[key] = item.message;
        }
      }
    } finally {
      this.submitting = false;
    }
  }
}
