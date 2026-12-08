import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { UserService } from '../../services/user.service';
import { UserSearchSelectComponent } from '../../components/user-search-select.component';
import { resolveError } from '../../utils/http';
import { TranslatePipe } from '../../utils/translate.pipe';
import {
  canRemoveMember,
  canToggleMember,
  filterTenantRoles,
  memberGuard,
  readTenantId,
  toTenantMemberRow,
  validateAddMember,
  type TenantMemberRow,
  type TenantRoleOption,
} from '../../utils/tenant-member';

/**
 * 租户成员管理（SPA-63 / SPA-63r）。
 *
 * 从租户列表行「成员」进入（`/admin/tenant/:id/members`）。成员列表、按用户模糊搜索后加入、
 * 启用/停用与移除；租户管理员（ManagerId）与自己受保护，按钮先藏起来而不是点了才报错。
 */
@Component({
  selector: 'app-tenant-member',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzIconModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    UserSearchSelectComponent,
    TranslatePipe,
  ],
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'tenantMember.title' | t }}<span class="muted"> {{ tenantTitle }}</span></h1>
          <p class="page-subtitle">{{ 'tenantMember.subtitle' | t }}</p>
        </div>
        <div class="page-actions">
          <a nz-button routerLink="/Admin/Tenant">{{ 'tenantMember.back' | t }}</a>
          <a nz-button [routerLink]="relationLink">{{ 'tenantMember.relation' | t }}</a>
        </div>
      </div>

      @if (denied) {
        <nz-alert nzType="warning" [nzMessage]="'tenantMember.noPermission' | t" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      } @else if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      @if (tenantId > 0) {
        <nz-card nzSize="small" [nzTitle]="'tenantMember.addTitle' | t" class="add-card">
          <div class="add-row">
            <app-user-search-select [value]="userId" (valueChange)="userId = $event"></app-user-search-select>
            <nz-select
              class="role-select"
              [(ngModel)]="roleIds"
              nzMode="multiple"
              nzPlaceHolder="{{ 'tenantMember.roles' | t }}"
              nzAllowClear>
              @for (role of roles; track role.id) {
                <nz-option [nzValue]="role.id" [nzLabel]="role.name"></nz-option>
              }
            </nz-select>
            <button nz-button nzType="primary" [nzLoading]="acting" (click)="addMember()">
              <span nz-icon nzType="user-add"></span>{{ 'tenantMember.add' | t }}
            </button>
          </div>
          <p class="muted add-hint">{{ 'tenantMember.searchHint' | t }}</p>
        </nz-card>

        <nz-card nzSize="small">
          <nz-spin [nzSpinning]="loading">
            @if (members.length) {
              <nz-table [nzData]="members" [nzShowPagination]="false" [nzFrontPagination]="false" nzSize="middle">
                <thead>
                  <tr>
                    <th>{{ 'tenantMember.user' | t }}</th>
                    <th>{{ 'tenantMember.roles' | t }}</th>
                    <th nzWidth="110px">{{ 'tenantMember.status' | t }}</th>
                    <th nzWidth="180px">{{ 'tenantMember.joined' | t }}</th>
                    <th nzWidth="190px">{{ 'tenantMember.actions' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of members; track row.id) {
                    <tr>
                      <td>{{ row.userName || ('#' + row.userId) }}</td>
                      <td>{{ row.roleNames || '-' }}</td>
                      <td>
                        <nz-tag [nzColor]="row.enable ? 'success' : 'default'">
                          {{ row.enable ? ('tenantMember.enable' | t) : ('tenantMember.disabled' | t) }}
                        </nz-tag>
                      </td>
                      <td>{{ row.joinedAt || '-' }}</td>
                      <td>
                        @if (guardOf(row) === 'admin') {
                          <span class="muted">{{ 'tenantMember.admin' | t }}</span>
                        }
                        @if (canToggle(row)) {
                          <button nz-button nzType="link" nzSize="small" [disabled]="acting" (click)="toggleMember(row)">
                            {{ row.enable ? ('tenantMember.disable' | t) : ('tenantMember.enable' | t) }}
                          </button>
                        }
                        @if (canRemove(row)) {
                          <button nz-button nzType="link" nzDanger nzSize="small" nz-popconfirm
                            [nzPopconfirmTitle]="'tenantMember.removeConfirm' | t" (nzOnConfirm)="removeMember(row)">
                            {{ 'tenantMember.remove' | t }}
                          </button>
                        } @else if (guardOf(row) === 'self') {
                          <span class="muted">{{ 'tenantMember.self' | t }}</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            } @else if (!loading) {
              <nz-empty [nzNotFoundContent]="'tenantMember.empty' | t"></nz-empty>
            }
          </nz-spin>
        </nz-card>
      } @else {
        <nz-empty [nzNotFoundContent]="'tenantMember.missingTenant' | t"></nz-empty>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .add-card {
        margin-bottom: var(--sp-3);
      }
      .add-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--sp-2);
      }
      .role-select {
        min-width: 220px;
        flex: 1 1 220px;
      }
      .add-hint {
        margin: var(--sp-2) 0 0;
        font-size: var(--fs-caption);
      }
    `,
  ],
})
export class TenantMemberComponent implements OnInit {
  tenantId = 0;
  tenantName = '';
  managerId = 0;
  currentUserId = 0;
  members: TenantMemberRow[] = [];
  roles: TenantRoleOption[] = [];
  loading = false;
  acting = false;
  errorMessage = '';
  /** 无权限查看该租户成员（HTTP 403） */
  denied = false;
  userId: number | undefined;
  roleIds: number[] = [];

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly api: ApiService,
    private readonly userService: UserService,
    private readonly message: NzMessageService,
    private readonly i18n: I18nService,
  ) {}

  get tenantTitle(): string {
    return this.tenantName || `#${this.tenantId}`;
  }

  /** 租户关系页（成员关系标准列表）也带上租户编号 */
  get relationLink(): string {
    return `/Admin/TenantUser?tenantId=${this.tenantId}`;
  }

  async ngOnInit() {
    const query = this.route.snapshot.queryParams as Record<string, unknown>;
    const paramId = Number(this.route.snapshot.paramMap.get('id') ?? 0) || 0;
    this.tenantId = paramId || readTenantId(query);
    this.currentUserId = Number(this.userService.user()?.id ?? 0) || 0;
    if (!this.tenantId) {
      void this.router.navigate(['/error', 404]);
      return;
    }
    await this.load();
  }

  guardOf(row: TenantMemberRow): 'admin' | 'self' | null {
    return memberGuard(row, this.managerId, this.currentUserId);
  }

  canToggle(row: TenantMemberRow): boolean {
    return canToggleMember(row, this.managerId) && this.guardOf(row) !== 'admin';
  }

  canRemove(row: TenantMemberRow): boolean {
    return canRemoveMember(row, this.managerId, this.currentUserId);
  }

  private async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const client = this.api.api.client;
      const [tenantRes, roleRes] = await Promise.all([
        client.get(`/api/Admin/Tenant/${this.tenantId}`),
        client.get('/api/Admin/Role', { params: { pageIndex: 1, pageSize: 200 } }),
      ]);

      const tenant = unwrapRecord(tenantRes.data);
      this.tenantName = String(tenant['name'] ?? tenant['Name'] ?? '');
      this.managerId = Number(tenant['managerId'] ?? tenant['ManagerId'] ?? 0) || 0;

      this.members = await this.loadAllMembers();
      const roleRows = unwrapRows(roleRes.data).map((row) => ({
        id: Number(row['id'] ?? row['Id'] ?? 0) || 0,
        name: String(row['name'] ?? row['Name'] ?? ''),
      }));
      const scope = tenant['roleIds'] ?? tenant['RoleIds'];
      this.roles = filterTenantRoles(roleRows, scope);
    } catch (error) {
      this.denied = errorStatus(error) === 403;
      this.errorMessage = this.denied ? '' : resolveBizMessage(error) || this.i18n.t('tenantMember.loadFailed');
      this.members = [];
    } finally {
      this.loading = false;
    }
  }

  /**
   * 拉取当前租户的成员。
   *
   * 读取路径与主仓 `TenantUserController.Search` 一致：带 `tenantId` 的
   * `GET /api/Admin/TenantUser`（JSON 列表，缺租户时后端返回业务提示）。
   * 接口仍分页，必须拉完，不能只取第一页就当成全部。
   */
  private async loadAllMembers(): Promise<TenantMemberRow[]> {
    const pageSize = 200;
    const rows: TenantMemberRow[] = [];
    for (let pageIndex = 1; pageIndex <= 50; pageIndex++) {
      const res = await this.api.api.client.get('/api/Admin/TenantUser', {
        params: { tenantId: this.tenantId, pageIndex, pageSize },
      });
      const body = unwrapBody(res.data);
      const chunk = unwrapRows(res.data);
      rows.push(...chunk.map(toTenantMemberRow));
      const page = (body['page'] ?? {}) as Record<string, unknown>;
      const total = Number(page['totalCount'] ?? 0) || 0;
      const end = total > 0
        ? rows.length >= total
        : chunk.length < pageSize;
      if (end) break;
    }
    return rows;
  }

  async addMember() {
    const invalid = validateAddMember(this.userId);
    if (invalid) {
      this.message.warning(this.i18n.t(invalid));
      return;
    }
    this.acting = true;
    try {
      await this.api.api.client.post('/api/Admin/TenantUser/AddMember', null, {
        params: { tenantId: this.tenantId, userId: this.userId, roleIds: this.roleIds.join(',') },
      });
      this.message.success(this.i18n.t('tenantMember.added'));
      this.userId = undefined;
      this.roleIds = [];
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.failed'));
    } finally {
      this.acting = false;
    }
  }

  async toggleMember(row: TenantMemberRow) {
    if (!row.id) return;
    this.acting = true;
    try {
      await this.api.api.client.post('/api/Admin/TenantUser/ToggleMember', null, {
        params: { id: row.id, enable: !row.enable },
      });
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.failed'));
    } finally {
      this.acting = false;
    }
  }

  async removeMember(row: TenantMemberRow) {
    if (!row.id) return;
    this.acting = true;
    try {
      await this.api.api.client.post('/api/Admin/TenantUser/RemoveMember', null, { params: { id: row.id } });
      this.message.success(this.i18n.t('tenantMember.removed'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.failed'));
    } finally {
      this.acting = false;
    }
  }
}

/** 统一响应信封：取 data 本体 */
function unwrapRecord(body: unknown): Record<string, unknown> {
  const data = (body as { data?: unknown } | null | undefined)?.data;
  if (data && typeof data === 'object' && 'data' in (data as Record<string, unknown>)) {
    const inner = (data as { data?: unknown }).data;
    return inner && typeof inner === 'object' ? (inner as Record<string, unknown>) : (data as Record<string, unknown>);
  }
  return (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
}

/** 统一响应信封本体（保留 page 等分页字段） */
function unwrapBody(body: unknown): Record<string, unknown> {
  const payload = (body as Record<string, unknown> | null | undefined) ?? {};
  return payload && typeof payload === 'object' ? payload : {};
}

/** 统一响应信封：取列表本体 */
function unwrapRows(body: unknown): Record<string, unknown>[] {
  const payload = (body as { data?: unknown } | null | undefined)?.data;
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  const nested = (payload as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(nested) ? (nested as Record<string, unknown>[]) : [];
}

/** HTTP 状态码（共享包 ApiError 或原始响应） */
function errorStatus(error: unknown): number {
  const apiError = error as { status?: number; response?: { status?: number } } | null;
  return Number(apiError?.status ?? apiError?.response?.status ?? 0) || 0;
}

/** 后端业务提示（如「请从租户页面进入成员管理。」），优先于通用兜底文案 */
function resolveBizMessage(error: unknown): string {
  const apiError = error as { message?: unknown } | null;
  const message = typeof apiError?.message === 'string' ? apiError.message.trim() : '';
  if (message && !/status code|network error|failed to fetch/i.test(message)) return message;
  return '';
}
