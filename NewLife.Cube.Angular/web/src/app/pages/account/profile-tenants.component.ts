import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '../../services/i18n.service';
import { UserService } from '../../services/user.service';
import { TranslatePipe } from '../../utils/translate.pipe';
import {
  canManageMembers,
  resolveCurrentTenant,
  showSystemTenantConsole,
  tenantErrorMessage,
  tenantMembersLink,
  tenantNameOf,
  toTenantRows,
  type TenantMembershipResult,
  type TenantRow,
} from '../../utils/tenant';

/**
 * 我的租户。
 *
 * 数据来自 GET /Auth/Tenants，只返回当前用户的全部成员关系（含停用关系与停用租户）。
 * 切换成功后整页刷新，菜单与数据随租户变化；系统管理员在租户内可返回管理后台。
 */
@Component({
  selector: 'app-profile-tenants',
  standalone: true,
  imports: [
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzIconModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-spin [nzSpinning]="loading">
      <nz-card [nzTitle]="'tenant.myTenants' | t" class="tenants-card">
        <div nz-card-extra>
          <a nz-button routerLink="/profile">{{ 'profile.title' | t }}</a>
        </div>

        @if (error) {
          <nz-alert nzType="error" [nzMessage]="error" nzShowIcon class="tenants-alert"></nz-alert>
        }

        @if (data && !data.enableTenant && !loading) {
          <div class="tenant-empty">{{ 'tenant.notEnabled' | t }}</div>
        } @else if (data) {
          <div class="tenant-current">
            <span class="tenant-label">{{ 'tenant.current' | t }}</span>
            <nz-tag nzColor="success">{{ currentTenantName }}</nz-tag>
            @if (currentTenantCode) {
              <span class="tenant-code">{{ currentTenantCode }}</span>
            }
          </div>

          @if (rows.length) {
            <nz-table #tenantTable [nzData]="rows" [nzShowPagination]="false" [nzFrontPagination]="false" nzSize="middle" nzBordered>
              <thead>
                <tr>
                  <th>{{ 'tenant.name' | t }}</th>
                  <th>{{ 'tenant.code' | t }}</th>
                  <th>{{ 'tenant.role' | t }}</th>
                  <th>{{ 'tenant.status' | t }}</th>
                  <th>{{ 'tenant.joinedAt' | t }}</th>
                  <th>{{ 'tenant.actions' | t }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of tenantTable.data; track row.tenantId) {
                  <tr>
                    <td>
                      <span class="tenant-name">{{ tenantName(row) }}</span>
                      @if (row.isCurrent) {
                        <nz-tag nzColor="success">{{ 'tenant.current' | t }}</nz-tag>
                      }
                    </td>
                    <td>{{ row.code || '-' }}</td>
                    <td>{{ row.roleNames || '-' }}</td>
                    <td>
                      <nz-tag [nzColor]="row.enabled ? 'success' : 'default'">
                        {{ row.enabled ? ('tenant.enabled' | t) : ('tenant.disabled' | t) }}
                      </nz-tag>
                    </td>
                    <td>{{ row.joinTimeText }}</td>
                    <td>
                      @if (row.isCurrent) {
                        <span class="tenant-muted">{{ 'tenant.current' | t }}</span>
                      } @else if (row.canSwitch) {
                        <button nz-button nzType="primary" nzSize="small" [nzLoading]="switching === row.tenantId" (click)="switchTenant(row.tenantId)">
                          {{ 'tenant.switch' | t }}
                        </button>
                      } @else {
                        <span class="tenant-muted">{{ 'tenant.cannotSwitch' | t }}</span>
                      }
                      @if (canManage(row)) {
                        <a nz-button nzType="link" nzSize="small" [routerLink]="membersLink(row)">
                          <span nz-icon nzType="team"></span>{{ 'tenantMember.manage' | t }}
                        </a>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          } @else if (!loading) {
            <div class="tenant-empty">{{ 'tenant.noTenants' | t }}</div>
          }

          @if (showSystemConsole) {
            <div class="tenant-console">
              <button nz-button nzType="primary" [nzLoading]="switching === 0" (click)="switchTenant(0)">
                {{ 'tenant.backToAdmin' | t }}
              </button>
            </div>
          }
        }
      </nz-card>
    </nz-spin>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .tenants-card {
        max-width: 960px;
        margin: 0 auto;
      }
      .tenants-alert {
        margin-bottom: 12px;
      }
      .tenant-current {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 12px;
        flex-wrap: wrap;
      }
      .tenant-label {
        font-size: 13px;
        color: var(--text-3);
      }
      .tenant-code {
        font-size: 12px;
        color: var(--text-3);
      }
      .tenant-name {
        margin-right: 8px;
      }
      .tenant-muted,
      .tenant-empty {
        font-size: 13px;
        color: var(--text-3);
      }
      .tenant-console {
        margin-top: 16px;
      }
    `,
  ],
})
export class ProfileTenantsComponent implements OnInit {
  loading = false;
  switching: number | null = null;
  error = '';
  data: TenantMembershipResult | null = null;
  rows: TenantRow[] = [];

  constructor(
    private userService: UserService,
    private i18n: I18nService,
  ) {}

  async ngOnInit() {
    await this.load();
  }

  get currentTenantView() {
    return resolveCurrentTenant(this.data, this.userService.user());
  }

  get currentTenantName(): string {
    const view = this.currentTenantView;
    if (view.isAdminConsole) {
      const isSystem = this.data?.isSystemAdmin === true || this.userService.user()?.isSystemAdmin === true;
      return isSystem ? this.i18n.t('tenant.admin') : '-';
    }
    return view.name || '-';
  }

  get currentTenantCode(): string {
    return this.currentTenantView.code;
  }

  get showSystemConsole(): boolean {
    return showSystemTenantConsole(this.data);
  }

  tenantName(row: TenantRow): string {
    return tenantNameOf(row);
  }

  /** 成员管理入口：系统管理员与成员本人所在的有效租户可进入 */
  canManage(row: TenantRow): boolean {
    return canManageMembers(row, this.data?.isSystemAdmin === true || this.userService.user()?.isSystemAdmin === true);
  }

  membersLink(row: TenantRow): string {
    return tenantMembersLink(row.tenantId);
  }

  private async load() {
    this.loading = true;
    this.error = '';
    try {
      this.data = await this.userService.fetchTenants();
      this.rows = toTenantRows(this.data);
    } catch (error) {
      this.data = null;
      this.rows = [];
      this.error = tenantErrorMessage(error, this.i18n.t('tenant.loadFailed'));
    } finally {
      this.loading = false;
    }
  }

  async switchTenant(tenantId: number) {
    if (this.switching !== null || tenantId === Number(this.data?.currentTenantId ?? 0)) return;
    this.switching = tenantId;
    this.error = '';
    try {
      const res = await this.userService.switchTenant(tenantId);
      if (res.code !== 0) {
        this.error = res.message || this.i18n.t('tenant.switchFailed');
      }
    } catch (error) {
      this.error = tenantErrorMessage(error, this.i18n.t('tenant.switchFailed'));
    } finally {
      this.switching = null;
    }
  }
}
