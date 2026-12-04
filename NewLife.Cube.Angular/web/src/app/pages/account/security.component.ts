import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { Router, RouterLink } from '@angular/router';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSpaceModule } from 'ng-zorro-antd/space';
import { NzMessageService } from 'ng-zorro-antd/message';
import type { BindsResult, LoginConfig, UserBind, UserInfo } from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { UserService } from '../../services/user.service';
import { AiService } from '../../services/ai.service';
import { I18nService } from '../../services/i18n.service';
import { validateChangePassword, type PasswordSecurity } from '../../utils/password';
import { TranslatePipe } from '../../utils/translate.pipe';

@Component({
  selector: 'app-security',
  standalone: true,
  imports: [
    FormsModule,
    CdkTextareaAutosize,
    RouterLink,
    NzCardModule,
    NzDescriptionsModule,
    NzFormModule,
    NzInputModule,
    NzButtonModule,
    NzSelectModule,
    NzAlertModule,
    NzTagModule,
    NzTableModule,
    NzModalModule,
    NzPopconfirmModule,
    NzDividerModule,
    NzGridModule,
    NzIconModule,
    NzSpinModule,
    NzSpaceModule,  
    TranslatePipe,
  ],
  template: `
    <nz-spin [nzSpinning]="loading">
      <div class="security-page">
        <nz-card [nzTitle]="'security.title' | t">
          <div nz-card-extra><a nz-button routerLink="/profile">{{ 'profile.title' | t }}</a></div>
          <nz-descriptions nzBordered [nzColumn]="2">
            <nz-descriptions-item [nzTitle]="'common.username' | t">{{ profile?.name || '-' }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'common.role' | t">{{ profile?.roleName || '-' }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'common.email' | t">
              {{ profile?.mail || ('common.unbound' | t) }}
              @if (profile?.mail) {
                <nz-tag [nzColor]="profile!.mailVerified ? 'success' : 'warning'">
                  {{ profile!.mailVerified ? ('common.verified' | t) : ('common.unverified' | t) }}
                </nz-tag>
              }
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'common.mobile' | t">
              {{ profile?.mobile || ('common.unbound' | t) }}
              @if (profile?.mobile) {
                <nz-tag [nzColor]="profile!.mobileVerified ? 'success' : 'warning'">
                  {{ profile!.mobileVerified ? ('common.verified' | t) : ('common.unverified' | t) }}
                </nz-tag>
              }
            </nz-descriptions-item>
          </nz-descriptions>

          <nz-divider [nzText]="'security.contactTitle' | t" nzOrientation="left"></nz-divider>
          <form nz-form nzLayout="inline">
            <nz-form-item>
              <nz-form-label>{{ 'common.channel' | t }}</nz-form-label>
              <nz-form-control>
                <nz-select [(ngModel)]="contactChannel" name="contactChannel" style="width: 110px">
                  <nz-option nzValue="mail" [nzLabel]="'common.email' | t"></nz-option>
                  <nz-option nzValue="sms" [nzLabel]="'common.mobile' | t"></nz-option>
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'security.newAccount' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="contactAccount" name="contactAccount" [placeholder]="'activate.accountPlaceholder' | t" style="width: 220px" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'common.code' | t }}</nz-form-label>
              <nz-form-control>
                <div class="inline-code">
                  <input nz-input [(ngModel)]="contactCode" name="contactCode" [placeholder]="'common.code' | t" style="width: 120px" />
                  <button nz-button type="button" [disabled]="contactCountdown > 0" (click)="sendContactCode()">
                    {{ contactCountdown > 0 ? contactCountdown + 's' : ('common.getCode' | t) }}
                  </button>
                </div>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <button nz-button nzType="primary" [nzLoading]="verifying" (click)="verifyContact()">{{ 'security.verify' | t }}</button>
            </nz-form-item>
          </form>
        </nz-card>

        <nz-card [nzTitle]="'security.changeTitle' | t">
          @if (passwordError) {
            <nz-alert nzType="error" [nzMessage]="passwordError" nzShowIcon style="margin-bottom: 12px"></nz-alert>
          }
          <form nz-form nzLayout="vertical">
            <div nz-row [nzGutter]="16">
              <div nz-col [nzXs]="24" [nzSm]="8">
                <nz-form-item>
                  <nz-form-label>{{ 'security.oldPassword' | t }}</nz-form-label>
                  <nz-form-control>
                    <input nz-input type="password" [(ngModel)]="passwordForm.oldPassword" name="oldPassword" [placeholder]="'security.oldPasswordPlaceholder' | t" />
                  </nz-form-control>
                </nz-form-item>
              </div>
              <div nz-col [nzXs]="24" [nzSm]="8">
                <nz-form-item>
                  <nz-form-label>{{ 'common.newPassword' | t }}</nz-form-label>
                  <nz-form-control>
                    <input nz-input type="password" [(ngModel)]="passwordForm.newPassword" name="newPassword" />
                  </nz-form-control>
                </nz-form-item>
              </div>
              <div nz-col [nzXs]="24" [nzSm]="8">
                <nz-form-item>
                  <nz-form-label>{{ 'security.newPasswordConfirm' | t }}</nz-form-label>
                  <nz-form-control>
                    <input nz-input type="password" [(ngModel)]="passwordForm.newPassword2" name="newPassword2" />
                  </nz-form-control>
                </nz-form-item>
              </div>
            </div>
            <button nz-button nzType="primary" [nzLoading]="changing" (click)="changePassword()">{{ 'security.changeTitle' | t }}</button>
          </form>
        </nz-card>

        <nz-card [nzTitle]="'security.mfaTitle' | t">
          <nz-space nzDirection="vertical" style="width: 100%">
            @if (!mfaAvailable) {
              <nz-alert nzType="info" [nzMessage]="'security.mfaUnavailable' | t" nzShowIcon></nz-alert>
            } @else {
              <div class="security-row">
                <span>{{ 'security.status' | t }}</span>
                <nz-tag [nzColor]="mfaEnabled ? 'success' : 'default'">{{ mfaEnabled ? ('common.on' | t) : ('common.off' | t) }}</nz-tag>
                @if (!mfaEnabled) {
                  <button nz-button nzType="primary" nzSize="small" [nzLoading]="mfaLoading" (click)="startMfaSetup()">{{ 'common.enable' | t }}</button>
                } @else {
                  <button nz-button nzType="primary" nzDanger nzSize="small" (click)="mfaDisableVisible = true">{{ 'common.disable' | t }}</button>
                }
              </div>
            }
          </nz-space>
        </nz-card>

        <nz-card [nzTitle]="'security.bindsTitle' | t">
          @if (!binds?.connects?.length) {
            <p class="muted">{{ 'security.noBinds' | t }}</p>
          } @else {
            <nz-table [nzData]="binds!.connects!" nzSize="small" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'security.platform' | t }}</th>
                  <th>{{ 'profile.nickname' | t }}</th>
                  <th>{{ 'security.bindTime' | t }}</th>
                  <th nzWidth="90px">{{ 'common.operation' | t }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of binds!.connects!; track row.id ?? row.provider) {
                  <tr>
                    <td>{{ row.provider }}</td>
                    <td>{{ row.nickName || '-' }}</td>
                    <td>{{ row.createTime || '-' }}</td>
                    <td>
                      <button nz-button nzType="link" nzDanger nzSize="small" nz-popconfirm [nzPopconfirmTitle]="'security.unbindConfirm' | t" (nzOnConfirm)="unbind(row)">{{ 'security.unbind' | t }}</button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @if (binds?.oAuthItems?.length) {
            <div class="bind-platforms">
              <span class="muted">{{ 'security.bindable' | t }}</span>
              @for (item of binds!.oAuthItems!; track item.name) {
                <a nz-button nzSize="small" [href]="bindUrl(item.name)" target="_self">
                  <span nz-icon nzType="link"></span>{{ item.nickName || item.name }}
                </a>
              }
            </div>
          }
        </nz-card>

        <nz-card [nzTitle]="'security.closeTitle' | t" class="danger-card">
          <nz-alert nzType="error" [nzMessage]="'security.closeWarning' | t" nzShowIcon></nz-alert>
          <button nz-button nzType="primary" nzDanger style="margin-top: 12px" [nzLoading]="closing" (click)="closeVisible = true">{{ 'security.closeTitle' | t }}</button>
        </nz-card>
      </div>
    </nz-spin>

    <nz-modal [(nzVisible)]="mfaSetupVisible" [nzTitle]="'security.mfaSetupTitle' | t" [nzFooter]="null" [nzWidth]="520">
      <ng-container *nzModalContent>
        <nz-alert nzType="info" [nzMessage]="'security.mfaSetupHint' | t" nzShowIcon style="margin-bottom: 12px"></nz-alert>
        @if (mfaQrCodeUri) {
          <p class="muted">{{ 'security.qrUri' | t }}</p>
          <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="2" [ngModel]="mfaQrCodeUri" name="mfaUri" readonly></textarea>
        }
        <p class="muted">{{ 'security.secret' | t }}<strong>{{ mfaSecret }}</strong></p>
        <input nz-input [(ngModel)]="mfaCode" name="mfaCode" [placeholder]="'security.mfaCodePlaceholder' | t" style="margin-bottom: 12px" />
        <div class="modal-actions">
          <button nz-button nzType="primary" [nzLoading]="mfaActivating" (click)="activateMfa()">{{ 'security.mfaConfirm' | t }}</button>
          <button nz-button (click)="mfaSetupVisible = false">{{ 'common.cancel' | t }}</button>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal [(nzVisible)]="mfaDisableVisible" [nzTitle]="'security.mfaDisableTitle' | t" [nzOkLoading]="mfaDisabling" (nzOnOk)="disableMfa()" [nzWidth]="440">
      <ng-container *nzModalContent>
        <p class="muted">{{ 'security.mfaDisableHint' | t }}</p>
        <input nz-input [(ngModel)]="mfaCode" name="mfaDisableCode" [placeholder]="'security.mfaDisablePlaceholder' | t" />
      </ng-container>
    </nz-modal>

    <nz-modal [(nzVisible)]="closeVisible" [nzTitle]="'security.closeTitle' | t" [nzOkDanger]="true" [nzOkText]="'security.closePermanent' | t"
      [nzOkLoading]="closing" [nzOkDisabled]="!canCloseAccount" (nzOnOk)="closeAccount()" [nzWidth]="480">
      <ng-container *nzModalContent>
        <nz-alert nzType="error" [nzMessage]="'security.closeConfirmHint' | t" nzShowIcon style="margin-bottom: 12px"></nz-alert>
        <p class="muted">{{ 'security.currentAccount' | t }}<strong>{{ profile?.name || userService.displayName() || '-' }}</strong></p>
        <input nz-input [(ngModel)]="closeConfirm" [placeholder]="'security.closePlaceholder' | t" autocomplete="off" />
      </ng-container>
    </nz-modal>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .security-page {
        display: flex;
        flex-direction: column;
        gap: 16px;
        max-width: 1100px;
        margin: 0 auto;
      }
      .inline-code {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .security-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .bind-platforms {
        margin-top: 8px;
      }
      .muted {
        color: var(--cube-text-secondary);
      }
      .modal-actions {
        display: flex;
        gap: 8px;
      }
    `,
  ],
})
export class SecurityComponent implements OnInit, OnDestroy {
  loading = false;
  profile: UserInfo | null = null;
  config: LoginConfig | null = null;
  binds: BindsResult | null = null;

  contactChannel: 'mail' | 'sms' = 'mail';
  contactAccount = '';
  contactCode = '';
  contactCountdown = 0;
  verifying = false;

  passwordForm = { oldPassword: '', newPassword: '', newPassword2: '' };
  passwordError = '';
  changing = false;

  mfaAvailable = false;
  mfaEnabled = false;
  mfaSetupVisible = false;
  mfaDisableVisible = false;
  mfaSecret = '';
  mfaQrCodeUri = '';
  mfaCode = '';
  mfaActivating = false;
  mfaDisabling = false;
  mfaLoading = false;

  closing = false;
  closeVisible = false;
  closeConfirm = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private api: ApiService,
    private userService: UserService,
    private ai: AiService,
    private message: NzMessageService,
    private router: Router,
    private i18n: I18nService,
  ) {}

  /** 注销需输入登录名确认 */
  get canCloseAccount(): boolean {
    if (!this.closeConfirm.trim()) return false;
    const name = (this.profile?.name || this.userService.user()?.name || '').trim();
    return !!name && this.closeConfirm.trim().toLowerCase() === name.toLowerCase();
  }

  async ngOnInit() {
    this.ai.resetPageContext();
    await this.load();
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private get security(): PasswordSecurity | null {
    return (this.config?.security as PasswordSecurity | undefined) ?? null;
  }

  private async load() {
    this.loading = true;
    try {
      const [profileRes, configRes, bindsRes, statusRes] = await Promise.all([
        this.api.user.profile(),
        this.api.user.getLoginConfig().catch(() => null),
        this.api.user.binds().catch(() => null),
        this.api.user.mfaStatus().catch(() => null),
      ]);
      this.profile = profileRes.data ?? this.userService.user();
      this.config = configRes?.data ?? null;
      this.binds = bindsRes?.data ?? null;
      this.mfaAvailable = statusRes?.data?.available ?? this.config?.security?.mfaAvailable ?? false;
      this.mfaEnabled = statusRes?.data?.enabled ?? false;
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('security.errLoadFailed'));
    } finally {
      this.loading = false;
    }
  }

  async sendContactCode() {
    if (!this.contactAccount.trim()) {
      this.message.warning(this.i18n.t('security.errContactRequired'));
      return;
    }
    try {
      const res = await this.api.user.sendCode({
        channel: this.contactChannel === 'mail' ? 'Mail' : 'Sms',
        username: this.contactAccount.trim(),
        action: 'bind',
      });
      if (res.code !== 0) {
        this.message.error(res.message || this.i18n.t('common.sendFailed'));
        return;
      }
      this.message.success(this.i18n.t('security.msgCodeSent'));
      this.contactCountdown = 60;
      if (this.timer) clearInterval(this.timer);
      this.timer = setInterval(() => {
        this.contactCountdown -= 1;
        if (this.contactCountdown <= 0 && this.timer) clearInterval(this.timer);
      }, 1000);
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('common.sendFailed'));
    }
  }

  async verifyContact() {
    if (!this.contactAccount.trim() || !this.contactCode.trim()) {
      this.message.warning(this.i18n.t('security.errVerifyInput'));
      return;
    }
    this.verifying = true;
    try {
      const res = await this.api.user.verifyContact({
        channel: this.contactChannel,
        account: this.contactAccount.trim(),
        code: this.contactCode.trim(),
      });
      if (res.code === 0) {
        this.message.success(this.i18n.t('security.msgVerified'));
        await this.userService.fetchUserInfo();
        await this.load();
      } else {
        this.message.error(res.message || this.i18n.t('security.errVerifyFailed'));
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('security.errVerifyFailed'));
    } finally {
      this.verifying = false;
    }
  }

  async changePassword() {
    this.passwordError = '';
    const errors = validateChangePassword(
      this.passwordForm.newPassword,
      this.passwordForm.newPassword2,
      this.security,
      this.i18n.lang(),
    );
    if (errors.newPassword || errors.newPassword2) {
      this.passwordError = errors.newPassword || errors.newPassword2 || '';
      return;
    }
    this.changing = true;
    try {
      const res = await this.api.user.changePassword({ ...this.passwordForm });
      if (res.code === 0) {
        this.message.success(this.i18n.t('security.msgPasswordChanged'));
        this.passwordForm = { oldPassword: '', newPassword: '', newPassword2: '' };
      } else {
        this.passwordError = res.message || this.i18n.t('security.errChangeFailed');
      }
    } catch (error) {
      this.passwordError = error instanceof Error ? error.message : this.i18n.t('security.errChangeFailed');
    } finally {
      this.changing = false;
    }
  }

  async startMfaSetup() {
    this.mfaLoading = true;
    try {
      const res = await this.api.user.mfaSetup();
      if (res.data) {
        this.mfaSecret = res.data.secret;
        this.mfaQrCodeUri = res.data.qrCodeUri;
        this.mfaCode = '';
        this.mfaSetupVisible = true;
      } else {
        this.message.error(res.message || this.i18n.t('security.errInitFailed'));
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('security.errInitFailed'));
    } finally {
      this.mfaLoading = false;
    }
  }

  async activateMfa() {
    if (!this.mfaCode.trim()) {
      this.message.warning(this.i18n.t('security.errCodeRequired'));
      return;
    }
    this.mfaActivating = true;
    try {
      const res = await this.api.user.mfaActivate(this.mfaCode.trim());
      if (res.code === 0) {
        this.message.success(this.i18n.t('security.msgMfaEnabled', (res.data?.backupCodes ?? []).join(' ')));
        this.mfaEnabled = true;
        this.mfaSetupVisible = false;
      } else {
        this.message.error(res.message || this.i18n.t('security.errVerifyFailed'));
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('security.errVerifyFailed'));
    } finally {
      this.mfaActivating = false;
    }
  }

  async disableMfa() {
    if (!this.mfaCode.trim()) {
      this.message.warning(this.i18n.t('security.errCodeRequired'));
      return;
    }
    this.mfaDisabling = true;
    try {
      const res = await this.api.user.mfaDisable(this.mfaCode.trim());
      if (res.code === 0) {
        this.message.success(this.i18n.t('security.msgMfaDisabled'));
        this.mfaEnabled = false;
        this.mfaDisableVisible = false;
        this.mfaCode = '';
      } else {
        this.message.error(res.message || this.i18n.t('security.errDisableFailed'));
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('security.errDisableFailed'));
    } finally {
      this.mfaDisabling = false;
    }
  }

  async unbind(row: UserBind) {
    if (!row.provider) return;
    try {
      const res = await this.api.user.unbind(row.provider);
      if (res.code === 0) {
        this.message.success(this.i18n.t('security.msgUnbound'));
        this.binds = (await this.api.user.binds()).data ?? this.binds;
      } else {
        this.message.error(res.message || this.i18n.t('security.errUnbindFailed'));
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('security.errUnbindFailed'));
    }
  }

  /** 绑定第三方：跳 SSO 登录，回跳安全中心 */
  bindUrl(provider?: string): string {
    const name = encodeURIComponent(provider ?? '');
    const back = encodeURIComponent(`${location.origin}/profile/security`);
    return `/Sso/Login/${name}?r=${back}`;
  }

  async closeAccount() {
    if (!this.canCloseAccount) {
      this.message.warning(this.i18n.t('security.errCloseConfirm'));
      return;
    }
    this.closing = true;
    try {
      const res = await this.api.user.closeAccount();
      if (res.code !== 0) {
        this.message.error(res.message || this.i18n.t('security.errCloseFailed'));
        return;
      }
      this.closeVisible = false;
      this.message.success(this.i18n.t('security.msgClosed'));
      await this.userService.logout();
      await this.router.navigate(['/login']);
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('security.errCloseFailed'));
    } finally {
      this.closing = false;
    }
  }
}
