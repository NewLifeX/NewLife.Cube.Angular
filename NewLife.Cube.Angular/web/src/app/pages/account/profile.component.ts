import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { RouterLink } from '@angular/router';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzAvatarModule } from 'ng-zorro-antd/avatar';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import type { UserInfo } from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { UserService } from '../../services/user.service';
import { AiService } from '../../services/ai.service';
import { I18nService } from '../../services/i18n.service';
import { formatDateTime } from '../../utils/format';
import { IMAGE_ACCEPT, validateUpload } from '../../utils/sanitize';
import { findCurrentTenant, tenantErrorMessage, tenantNameOf, type TenantMembership, type TenantMembershipResult } from '../../utils/tenant';
import { TranslatePipe } from '../../utils/translate.pipe';
import { fileNameFromDisposition, saveBlob } from '../../utils/download';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    FormsModule,
    CdkTextareaAutosize,
    RouterLink,
    NzCardModule,
    NzFormModule,
    NzInputModule,
    NzButtonModule,
    NzSelectModule,
    NzDatePickerModule,
    NzAvatarModule,
    NzAlertModule,
    NzGridModule,
    NzSpinModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-spin [nzSpinning]="loading">
      <nz-card [nzTitle]="'profile.title' | t" class="profile-card">
        <div nz-card-extra class="profile-actions">
          <a nz-button routerLink="/home">{{ 'profile.backHome' | t }}</a>
          <a nz-button routerLink="/profile/security">{{ 'profile.security' | t }}</a>
          <button nz-button [nzLoading]="exporting" (click)="exportPersonal()" data-testid="export-personal">
            {{ 'profile.exportData' | t }}
          </button>
          <button nz-button nzType="primary" [nzLoading]="saving" (click)="save()">{{ 'common.save' | t }}</button>
        </div>

        @if (error) {
          <nz-alert nzType="error" [nzMessage]="error" nzShowIcon style="margin-bottom: 12px"></nz-alert>
        }

        <div class="avatar-block">
          <nz-avatar [nzSize]="72" [nzSrc]="form.avatar || undefined" [nzText]="initial"></nz-avatar>
          <div class="avatar-actions">
            <input nz-input [(ngModel)]="form.avatar" [placeholder]="'profile.avatarUrl' | t" style="width: 320px" />
            <button nz-button [nzLoading]="uploading" (click)="avatarInput.click()">{{ 'profile.uploadAvatar' | t }}</button>
            <input #avatarInput type="file" accept="image/*" class="hidden-input" (change)="onAvatarFile($event)" />
          </div>
        </div>

        @if (showTenantSummary) {
          <div class="tenant-summary">
            <div class="tenant-summary-head">
              <span class="tenant-summary-title">{{ 'tenant.myTenants' | t }}</span>
              <a nz-button nzType="link" routerLink="/profile/tenants">{{ 'tenant.viewAll' | t }}</a>
            </div>
            <div class="tenant-current">
              <span class="tenant-label">{{ 'tenant.current' | t }}</span>
              <nz-tag nzColor="success">{{ currentTenantName }}</nz-tag>
            </div>
            <div class="tenant-tags">
              @for (item of tenantItems; track item.tenantId) {
                <nz-tag [nzColor]="isTenantCurrent(item) ? 'success' : 'default'">{{ tenantName(item) }}</nz-tag>
              }
              @if (!tenantItems.length) {
                <span class="tenant-empty">{{ 'tenant.noTenants' | t }}</span>
              }
            </div>
            @if (tenantError) {
              <div class="tenant-error">{{ tenantError }}</div>
            }
          </div>
        }

        <form nz-form nzLayout="vertical">
          <div nz-row [nzGutter]="16">
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'common.username' | t }}</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="form.name" name="name" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'common.role' | t }}</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="form.roleName || '-'" name="roleName" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.nickname' | t }}</nz-form-label>
                <nz-form-control><input nz-input [(ngModel)]="form.displayName" name="displayName" /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.gender' | t }}</nz-form-label>
                <nz-form-control>
                  <nz-select [(ngModel)]="form.sex" name="sex" style="width: 100%">
                    <nz-option [nzValue]="0" [nzLabel]="'common.unknown' | t"></nz-option>
                    <nz-option [nzValue]="1" [nzLabel]="'profile.genderMale' | t"></nz-option>
                    <nz-option [nzValue]="2" [nzLabel]="'profile.genderFemale' | t"></nz-option>
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'common.email' | t }}</nz-form-label>
                <nz-form-control><input nz-input [(ngModel)]="form.mail" name="mail" [placeholder]="'register.mailPlaceholder' | t" /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'common.mobile' | t }}</nz-form-label>
                <nz-form-control><input nz-input [(ngModel)]="form.mobile" name="mobile" [placeholder]="'login.phonePlaceholder' | t" /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.birthday' | t }}</nz-form-label>
                <nz-form-control>
                  <nz-date-picker [(ngModel)]="birthday" name="birthday" style="width: 100%"></nz-date-picker>
                </nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.registerTime' | t }}</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="registerTime" name="registerTime" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.onlineStatus' | t }}</nz-form-label>
                <nz-form-control>
                  <span class="status-dot" [class.online]="profileStats.online"></span>
                  {{ profileStats.online ? ('common.online' | t) : ('common.offline' | t) }}
                </nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.loginCount' | t }}</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="profileStats.logins" name="logins" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.lastLogin' | t }}</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="profileStats.lastLogin" name="lastLogin" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>{{ 'profile.lastLoginIp' | t }}</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="profileStats.lastLoginIp" name="lastLoginIp" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzSpan]="24">
              <nz-form-item>
                <nz-form-label>{{ 'common.remark' | t }}</nz-form-label>
                <nz-form-control>
                  <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="2" [(ngModel)]="form.remark" name="remark"></textarea>
                </nz-form-control>
              </nz-form-item>
            </div>
          </div>
        </form>
      </nz-card>
    </nz-spin>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .profile-card {
        max-width: 960px;
        margin: 0 auto;
      }
      .profile-actions {
        display: flex;
        gap: 8px;
      }
      .avatar-block {
        display: flex;
        align-items: center;
        gap: 16px;
        margin-bottom: 16px;
        flex-wrap: wrap;
      }
      .avatar-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .hidden-input {
        display: none;
      }
      .tenant-summary {
        margin-bottom: 16px;
        padding: 12px;
        border-radius: 8px;
        background: var(--bg-fill-2);
      }
      .tenant-summary-head,
      .tenant-current {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .tenant-summary-head {
        justify-content: space-between;
      }
      .tenant-summary-title {
        font-weight: 600;
      }
      .tenant-label,
      .tenant-empty,
      .tenant-error {
        font-size: 13px;
        color: var(--text-3);
      }
      .tenant-tags {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-top: 8px;
      }
      .tenant-error {
        margin-top: 8px;
        color: var(--danger);
      }
      .status-dot {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--text-4);
        margin-right: 6px;
      }
      .status-dot.online {
        background: var(--success);
        box-shadow: 0 0 0 3px rgba(82, 196, 26, 0.18);
      }
    `,
  ],
})
export class ProfileComponent implements OnInit {
  loading = false;
  saving = false;
  uploading = false;
  exporting = false;
  error = '';
  tenantSummary: TenantMembershipResult | null = null;
  tenantError = '';

  form = {
    name: '',
    displayName: '',
    roleName: '',
    sex: 0,
    mail: '',
    mobile: '',
    avatar: '',
    remark: '',
  };
  birthday: Date | null = null;
  registerTime = '';
  profileStats = { online: false, logins: 0, lastLogin: '', lastLoginIp: '' };

  constructor(
    private api: ApiService,
    private userService: UserService,
    private ai: AiService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  get initial(): string {
    return (this.form.displayName || this.form.name || 'U').charAt(0).toUpperCase();
  }

  async ngOnInit() {
    this.ai.resetPageContext();
    await Promise.allSettled([this.load(), this.loadTenantSummary()]);
  }

  get showTenantSummary(): boolean {
    return this.tenantSummary?.enableTenant === true || this.userService.user()?.enableTenant === true;
  }

  get tenantItems(): TenantMembership[] {
    if (this.tenantSummary?.enableTenant) return this.tenantSummary.items;
    return (this.userService.user()?.tenants ?? []).map((item) => ({
      tenantId: item.id,
      code: item.code,
      name: item.name,
      canSwitch: true,
    }));
  }

  get currentTenantName(): string {
    const current = Number(this.tenantSummary?.currentTenantId ?? this.userService.user()?.tenantId ?? 0);
    const item = findCurrentTenant(this.tenantSummary) ?? this.tenantItems.find((entry) => current > 0 && entry.tenantId === current);
    if (item) return tenantNameOf(item);
    const user = this.userService.user();
    if (user?.tenantName) return user.tenantName;
    return current === 0 && user?.isSystemAdmin ? this.i18n.t('tenant.admin') : '-';
  }

  isTenantCurrent(item: TenantMembership): boolean {
    if (item.isCurrent === true) return true;
    const current = Number(this.tenantSummary?.currentTenantId ?? this.userService.user()?.tenantId ?? 0);
    return current > 0 && item.tenantId === current;
  }

  tenantName(item: TenantMembership): string {
    return tenantNameOf(item);
  }

  private async loadTenantSummary() {
    try {
      this.tenantSummary = await this.userService.fetchTenants();
      this.tenantError = '';
    } catch (error) {
      this.tenantError = tenantErrorMessage(error, this.i18n.t('tenant.loadFailed'));
    }
  }

  private async load() {
    this.loading = true;
    this.error = '';
    try {
      const res = await this.api.user.profile();
      this.applyUser(res.data ?? this.userService.user());
    } catch (error) {
      this.applyUser(this.userService.user());
      this.error = error instanceof Error ? error.message : this.i18n.t('profile.loadFailed');
    } finally {
      this.loading = false;
    }
  }

  private applyUser(info: UserInfo | null | undefined) {
    if (!info) return;
    this.form.name = info.name ?? '';
    this.form.displayName = info.displayName ?? '';
    this.form.roleName = info.roleName ?? '';
    this.form.sex = Number(info.sex ?? 0) || 0;
    this.form.mail = info.mail ?? '';
    this.form.mobile = info.mobile ?? '';
    this.form.avatar = info.avatar ?? '';
    this.form.remark = info.remark ?? '';
    this.birthday = this.parseDate(info.birthday);
    this.registerTime = formatDateTime(info.registerTime);
    this.profileStats = {
      online: info.online === true,
      logins: Number(info.logins ?? 0) || 0,
      lastLogin: formatDateTime(info.lastLogin),
      lastLoginIp: info.lastLoginIP ?? '',
    };
  }

  private parseDate(value?: string | null): Date | null {
    if (!value || value.startsWith('0001-01-01')) return null;
    const date = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  private formatBirthday(): string | null {
    if (!this.birthday) return null;
    const pad = (num: number) => String(num).padStart(2, '0');
    return `${this.birthday.getFullYear()}-${pad(this.birthday.getMonth() + 1)}-${pad(this.birthday.getDate())}`;
  }

  async onAvatarFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const check = validateUpload(file, { accept: IMAGE_ACCEPT, maxSizeMB: 5 });
    if (!check.ok) {
      this.message.error(
        check.reason === 'size'
          ? this.i18n.t('profile.avatarTooLarge', 5, check.sizeMB)
          : this.i18n.t('profile.avatarType', check.ext || this.i18n.t('common.unknown')),
      );
      return;
    }
    this.uploading = true;
    try {
      const res = await this.api.page.uploadFile('/Admin/User', file, {
        id: Number(this.userService.user()?.id ?? 0),
        title: this.i18n.t('profile.avatarTitle'),
      });
      const path = res.data?.['filePath'];
      if (path) {
        this.form.avatar = String(path);
        this.message.success(this.i18n.t('profile.avatarUploaded'));
      } else {
        this.message.error(res.message || this.i18n.t('profile.uploadFailed'));
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : this.i18n.t('profile.uploadFailed'));
    } finally {
      this.uploading = false;
    }
  }

  async save() {
    this.saving = true;
    this.error = '';
    try {
      const res = await this.api.user.updateProfile({
        id: Number(this.userService.user()?.id ?? 0),
        displayName: this.form.displayName,
        sex: this.form.sex,
        mail: this.form.mail || null,
        mobile: this.form.mobile || null,
        birthday: this.formatBirthday(),
        avatar: this.form.avatar || null,
        remark: this.form.remark || null,
      });
      if (res.code !== 0) {
        this.error = res.message || this.i18n.t('profile.saveFailed');
        return;
      }
      this.message.success(this.i18n.t('profile.saved'));
      await this.userService.fetchUserInfo();
      this.applyUser(res.data ?? this.userService.user());
    } catch (error) {
      this.error = error instanceof Error ? error.message : this.i18n.t('profile.saveFailed');
    } finally {
      this.saving = false;
    }
  }

  /** 导出当前登录用户的个人数据（blob 下载，令牌不进 URL） */
  async exportPersonal() {
    this.exporting = true;
    try {
      const res = await this.api.api.client.get<Blob>('/api/Admin/User/ExportData', { responseType: 'blob' });
      const blob = res.data;
      if (!(blob instanceof Blob) || blob.size === 0) throw new Error('empty export');
      const disposition = String(res.headers?.['content-disposition'] ?? '');
      saveBlob(blob, fileNameFromDisposition(disposition) || 'personal-data.json');
      this.message.success(this.i18n.t('profile.exportSuccess'));
    } catch {
      this.message.error(this.i18n.t('profile.exportFailed'));
    } finally {
      this.exporting = false;
    }
  }
}
