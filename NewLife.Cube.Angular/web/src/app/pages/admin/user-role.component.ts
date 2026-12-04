import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import { AdminService } from '../../services/admin.service';
import { I18nService } from '../../services/i18n.service';
import { getFieldValue } from '@newlifex/cube';
import { resolveError } from '../../utils/http';
import { TranslatePipe } from '../../utils/translate.pipe';

interface RoleOption {
  id: number;
  value: string;
  name: string;
}

/**
 * 用户角色分配（H-03）。
 *
 * 主角色单选（RoleId）+ 角色组多选（RoleIds 逗号串），保存走
 * `PUT /api/Admin/User/{id}`，只提交角色字段，避免覆盖其它资料。
 */
@Component({
  selector: 'app-user-role',
  standalone: true,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'userRole.title' | t }}</h1>
          <p class="page-subtitle">{{ userName || ('userRole.userFallback' | t: userId) }} · {{ 'userRole.subtitle' | t }}</p>
        </div>
        <div class="page-actions">
          <button nz-button (click)="back()">{{ 'common.back' | t }}</button>
          <button nz-button nzType="primary" [nzLoading]="saving" [disabled]="!roles.length" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <nz-card nzSize="small">
        <nz-spin [nzSpinning]="loading">
          <form nz-form nzLayout="vertical" style="max-width: 560px">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'userRole.primary' | t }}</nz-form-label>
              <nz-form-control>
                <nz-select [(ngModel)]="roleId" name="roleId" [nzPlaceHolder]="'userRole.selectPrimary' | t" nzAllowClear>
                  @for (role of roles; track role.id) {
                    <nz-option [nzValue]="role.id" [nzLabel]="role.name"></nz-option>
                  }
                </nz-select>
                <div class="field-hint">{{ 'userRole.primaryHint' | t }}</div>
              </nz-form-control>
            </nz-form-item>

            <nz-form-item>
              <nz-form-label>{{ 'userRole.groups' | t }}</nz-form-label>
              <nz-form-control>
                <nz-select [(ngModel)]="roleIds" name="roleIds" nzMode="multiple" [nzPlaceHolder]="'userRole.selectGroups' | t" nzAllowClear>
                  @for (role of roles; track role.id) {
                    <nz-option [nzValue]="role.value" [nzLabel]="role.name"></nz-option>
                  }
                </nz-select>
                <div class="field-hint">{{ 'userRole.groupsHint' | t }}</div>
              </nz-form-control>
            </nz-form-item>
          </form>

          @if (currentRoles.length) {
            <div class="current-roles">
              <span class="muted">{{ 'userRole.current' | t }}</span>
              @for (role of currentRoles; track role) {
                <nz-tag>{{ role }}</nz-tag>
              }
            </div>
          }
        </nz-spin>
      </nz-card>
    </div>
  `,
  styles: [
    `
      .field-hint {
        margin-top: var(--sp-1);
        font-size: var(--fs-caption);
        color: var(--text-3);
      }
      .current-roles {
        margin-top: var(--sp-3);
        padding-top: var(--sp-3);
        border-top: 1px solid var(--border);
      }
    `,
  ],
})
export class UserRoleComponent implements OnInit {
  userId = 0;
  userName = '';
  loading = false;
  saving = false;
  errorMessage = '';
  roles: RoleOption[] = [];
  roleId: number | null = null;
  roleIds: string[] = [];
  currentRoles: string[] = [];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private admin: AdminService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  async ngOnInit() {
    this.userId = Number(this.route.snapshot.paramMap.get('id') ?? 0);
    if (!this.userId) {
      void this.router.navigate(['/error', 404]);
      return;
    }
    await this.load();
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const [user, roles] = await Promise.all([this.admin.user(this.userId), this.admin.roles()]);
      this.roles = roles.map((item) => ({
        id: Number(getFieldValue(item, 'Id') ?? 0),
        value: String(getFieldValue(item, 'Id') ?? ''),
        name: String(getFieldValue(item, 'Name') ?? getFieldValue(item, 'DisplayName') ?? ''),
      })).filter((item) => item.id > 0);
      this.userName = String(getFieldValue(user, 'Name') ?? getFieldValue(user, 'DisplayName') ?? '');
      const primary = Number(getFieldValue(user, 'RoleId') ?? 0);
      this.roleId = primary > 0 ? primary : null;
      const group = String(getFieldValue(user, 'RoleIds') ?? '');
      this.roleIds = group.split(',').map((item) => item.trim()).filter(Boolean);
      const names = String(getFieldValue(user, 'RoleNames') ?? getFieldValue(user, 'RoleName') ?? '');
      this.currentRoles = names.split(',').map((item) => item.trim()).filter(Boolean);
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.i18n.t('userRole.errLoadFailed');
    } finally {
      this.loading = false;
    }
  }

  async save() {
    this.saving = true;
    try {
      const primary = Number(this.roleId ?? 0);
      const group = this.roleIds
        .map((item) => item.trim())
        .filter((item) => !!item && Number(item) !== primary)
        .join(',');
      await this.admin.saveUserRoles(this.userId, primary, group);
      this.message.success(this.i18n.t('userRole.msgSaved'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.saveFailed'));
    } finally {
      this.saving = false;
    }
  }

  back() {
    void this.router.navigate(['/admin/settings/core']);
  }
}
