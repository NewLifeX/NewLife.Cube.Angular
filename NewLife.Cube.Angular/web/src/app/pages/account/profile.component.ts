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
import { NzMessageService } from 'ng-zorro-antd/message';
import type { UserInfo } from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { UserService } from '../../services/user.service';
import { AiService } from '../../services/ai.service';
import { formatDateTime } from '../../utils/format';
import { IMAGE_ACCEPT, validateUpload } from '../../utils/sanitize';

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
    NzSpinModule
  ],
  template: `
    <nz-spin [nzSpinning]="loading">
      <nz-card nzTitle="个人资料" class="profile-card">
        <div nz-card-extra class="profile-actions">
          <a nz-button routerLink="/home">返回首页</a>
          <a nz-button routerLink="/profile/security">安全设置</a>
          <button nz-button nzType="primary" [nzLoading]="saving" (click)="save()">保存</button>
        </div>

        @if (error) {
          <nz-alert nzType="error" [nzMessage]="error" nzShowIcon style="margin-bottom: 12px"></nz-alert>
        }

        <div class="avatar-block">
          <nz-avatar [nzSize]="72" [nzSrc]="form.avatar || undefined" [nzText]="initial"></nz-avatar>
          <div class="avatar-actions">
            <input nz-input [(ngModel)]="form.avatar" placeholder="头像地址" style="width: 320px" />
            <button nz-button [nzLoading]="uploading" (click)="avatarInput.click()">上传头像</button>
            <input #avatarInput type="file" accept="image/*" class="hidden-input" (change)="onAvatarFile($event)" />
          </div>
        </div>

        <form nz-form nzLayout="vertical">
          <div nz-row [nzGutter]="16">
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>用户名</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="form.name" name="name" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>角色</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="form.roleName || '-'" name="roleName" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>昵称</nz-form-label>
                <nz-form-control><input nz-input [(ngModel)]="form.displayName" name="displayName" /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>性别</nz-form-label>
                <nz-form-control>
                  <nz-select [(ngModel)]="form.sex" name="sex" style="width: 100%">
                    <nz-option [nzValue]="0" nzLabel="未知"></nz-option>
                    <nz-option [nzValue]="1" nzLabel="男"></nz-option>
                    <nz-option [nzValue]="2" nzLabel="女"></nz-option>
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>邮箱</nz-form-label>
                <nz-form-control><input nz-input [(ngModel)]="form.mail" name="mail" placeholder="请输入邮箱" /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>手机</nz-form-label>
                <nz-form-control><input nz-input [(ngModel)]="form.mobile" name="mobile" placeholder="请输入手机号" /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>生日</nz-form-label>
                <nz-form-control>
                  <nz-date-picker [(ngModel)]="birthday" name="birthday" style="width: 100%"></nz-date-picker>
                </nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>注册时间</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="registerTime" name="registerTime" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>在线状态</nz-form-label>
                <nz-form-control>
                  <span class="status-dot" [class.online]="profileStats.online"></span>
                  {{ profileStats.online ? '在线' : '离线' }}
                </nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>登录次数</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="profileStats.logins" name="logins" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>上次登录</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="profileStats.lastLogin" name="lastLogin" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzXs]="24" [nzSm]="12">
              <nz-form-item>
                <nz-form-label>上次登录 IP</nz-form-label>
                <nz-form-control><input nz-input [ngModel]="profileStats.lastLoginIp" name="lastLoginIp" disabled /></nz-form-control>
              </nz-form-item>
            </div>
            <div nz-col [nzSpan]="24">
              <nz-form-item>
                <nz-form-label>备注</nz-form-label>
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
  error = '';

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
  ) {}

  get initial(): string {
    return (this.form.displayName || this.form.name || 'U').charAt(0).toUpperCase();
  }

  async ngOnInit() {
    this.ai.resetPageContext();
    await this.load();
  }

  private async load() {
    this.loading = true;
    this.error = '';
    try {
      const res = await this.api.user.profile();
      this.applyUser(res.data ?? this.userService.user());
    } catch (error) {
      this.applyUser(this.userService.user());
      this.error = error instanceof Error ? error.message : '资料加载失败';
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
      this.message.error(check.reason === 'size' ? `头像超过 5 MB 限制（${check.sizeMB} MB）` : `不支持的图片类型：${check.ext || '未知'}`);
      return;
    }
    this.uploading = true;
    try {
      const res = await this.api.page.uploadFile('/Admin/User', file, {
        id: Number(this.userService.user()?.id ?? 0),
        title: '头像',
      });
      const path = res.data?.['filePath'];
      if (path) {
        this.form.avatar = String(path);
        this.message.success('头像已上传，保存后生效');
      } else {
        this.message.error(res.message || '上传失败');
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '上传失败');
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
        this.error = res.message || '保存失败';
        return;
      }
      this.message.success('资料已保存');
      await this.userService.fetchUserInfo();
      this.applyUser(res.data ?? this.userService.user());
    } catch (error) {
      this.error = error instanceof Error ? error.message : '保存失败';
    } finally {
      this.saving = false;
    }
  }
}
