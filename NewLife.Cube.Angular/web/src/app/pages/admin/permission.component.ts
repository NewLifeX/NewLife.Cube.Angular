import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { AdminService } from '../../services/admin.service';
import { I18nService } from '../../services/i18n.service';
import { resolveError } from '../../utils/http';
import {
  PERMISSION_FLAGS,
  buildPermissionString,
  buildPermissionTree,
  hasAnyPermission,
  nodeCheckState,
  togglePermission,
  type PermissionEditNode,
} from '../../utils/permission-tree';
import { applyPermissionBatch, canGrantReadOnly, type PermissionBatch } from '../../utils/permission-batch';
import { TranslatePipe } from '../../utils/translate.pipe';

/**
 * 角色权限树（H-02 / SPA-49r）。
 *
 * 后端 `/api/Admin/Role/PermissionTree` 返回菜单树与权限位，前端按 6 个权限位
 * 逐节点勾选：父节点联动后代，任一后代勾选自动补父位。保存串格式 `资源Id#掩码`。
 * 另提供「全部权限 / 只读权限 / 清空权限」整菜单快捷操作；`restricted` 为真
 * （租户管理员）时只能改动自己拥有的权限位，并在页头说明。
 */
@Component({
  selector: 'app-permission',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTagModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'permission.title' | t }}</h1>
          <p class="page-subtitle">
            {{ roleName || ('permission.roleFallback' | t: roleId) }} · {{ 'permission.granted' | t: grantedCount }}
          </p>
        </div>
        <div class="page-actions">
          <button nz-button routerLink="/admin/settings/core">{{ 'permission.backSettings' | t }}</button>
          <button nz-button nzType="primary" [nzLoading]="saving" [disabled]="!roots.length" (click)="save()">{{ 'admin.savePermissions' | t }}</button>
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      @if (restricted) {
        <nz-alert nzType="warning" [nzMessage]="'permission.restrictedHint' | t" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <nz-card nzSize="small">
        <nz-spin [nzSpinning]="loading">
          @if (flat.length) {
            <div class="perm-toolbar">
              <span class="perm-toolbar__label">{{ 'permission.batch' | t }}</span>
              <button nz-button nzSize="small" type="button" (click)="applyBatch('all')">
                <span nz-icon nzType="check-square"></span>{{ 'permission.grantAll' | t }}</button>
              <button nz-button nzSize="small" type="button" [disabled]="!readable" (click)="applyBatch('read')">
                <span nz-icon nzType="eye"></span>{{ 'permission.grantReadOnly' | t }}</button>
              <button nz-button nzSize="small" type="button" nzDanger
                nz-popconfirm [nzPopconfirmTitle]="'permission.revokeAllConfirm' | t"
                (nzOnConfirm)="applyBatch('none')">
                <span nz-icon nzType="stop"></span>{{ 'permission.revokeAll' | t }}</button>
              @if (restricted) {
                <span class="perm-toolbar__hint">{{ 'permission.restrictedHint' | t }}</span>
              }
            </div>
            <table class="perm-table">
              <thead>
                <tr>
                  <th class="perm-name">{{ 'permission.menu' | t }}</th>
                  @for (flag of flags; track flag.value) {
                    <th>{{ flag.key | t }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (node of flat; track node.id) {
                  <tr>
                    <td class="perm-name" [style.padding-left.px]="16 + node.depth * 20">
                      @if (node.children.length) {
                        <span nz-icon nzType="folder-open" class="perm-folder"></span>
                      } @else {
                        <span nz-icon nzType="file" class="perm-leaf"></span>
                      }
                      {{ node.displayName }}
                      @if (node.mask === 0) {
                        <nz-tag class="perm-none">{{ 'permission.none' | t }}</nz-tag>
                      }
                    </td>
                    @for (flag of flags; track flag.value) {
                      <td>
                        <label
                          nz-checkbox
                          [ngModel]="checkState(node, flag.value) === 'checked'"
                          [nzIndeterminate]="checkState(node, flag.value) === 'indeterminate'"
                          (ngModelChange)="toggle(node.id, flag.value, $event)"
                        ></label>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
            @if (!grantedCount) {
              <nz-alert nzType="info" [nzMessage]="'permission.emptyHint' | t" nzShowIcon style="margin-top: 16px"></nz-alert>
            }
          } @else if (!loading) {
            <nz-empty [nzNotFoundContent]="'permission.empty' | t"></nz-empty>
          }
        </nz-spin>
      </nz-card>
    </div>
  `,
  styles: [
    `
      .perm-table {
        width: 100%;
        border-collapse: collapse;
      }
      .perm-table th,
      .perm-table td {
        border-bottom: 1px solid var(--border);
        padding: var(--sp-2);
        text-align: center;
        white-space: nowrap;
      }
      .perm-table th.perm-name,
      .perm-table td.perm-name {
        text-align: left;
        white-space: normal;
      }
      .perm-folder {
        color: var(--brand);
        margin-right: var(--sp-1);
      }
      .perm-leaf {
        color: var(--text-3);
        margin-right: var(--sp-1);
      }
      .perm-none {
        margin-left: var(--sp-2);
        font-size: var(--sp-1);
      }
      .perm-toolbar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: var(--sp-2);
        margin-bottom: var(--sp-3);
      }
      .perm-toolbar__label {
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .perm-toolbar__hint {
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
    `,
  ],
})
export class PermissionComponent implements OnInit {
  flags = [...PERMISSION_FLAGS];
  roots: PermissionEditNode[] = [];
  flat: PermissionEditNode[] = [];
  roleId = 0;
  roleName = '';
  loading = false;
  saving = false;
  errorMessage = '';
  /** 受限模式（租户管理员）：只能改动自己拥有的权限位 */
  restricted = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private admin: AdminService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  get grantedCount(): number {
    return this.flat.filter((node) => node.mask !== 0).length;
  }

  /** 是否存在可授权的查看位（决定「只读权限」是否可用） */
  get readable(): boolean {
    return canGrantReadOnly(this.roots);
  }

  async ngOnInit() {
    this.roleId = Number(this.route.snapshot.paramMap.get('id') ?? 0);
    if (!this.roleId) {
      void this.router.navigate(['/error', 404]);
      return;
    }
    await this.load();
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const res = await this.admin.permissionTree(this.roleId);
      this.roleName = res.role?.name ?? '';
      this.restricted = (res as { restricted?: unknown }).restricted === true;
      this.roots = buildPermissionTree(res.tree ?? []);
      this.flat = this.flatten(this.roots);
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.i18n.t('permission.errLoadFailed');
    } finally {
      this.loading = false;
    }
  }

  /** 树 → 带层级的扁平行（复用同一节点引用） */
  private flatten(nodes: PermissionEditNode[], depth = 0): PermissionEditNode[] {
    const result: PermissionEditNode[] = [];
    for (const node of nodes) {
      result.push({ ...node, depth, children: node.children });
      result.push(...this.flatten(node.children, depth + 1));
    }
    return result;
  }

  checkState(node: PermissionEditNode, flag: number): 'checked' | 'indeterminate' | 'unchecked' {
    return nodeCheckState(node, flag);
  }

  toggle(nodeId: number, flag: number, checked: boolean) {
    this.roots = togglePermission(this.roots, nodeId, flag, checked);
    this.flat = this.flatten(this.roots);
  }

  /** 整菜单快捷操作：全部权限 / 只读权限 / 清空权限 */
  applyBatch(kind: PermissionBatch) {
    this.roots = applyPermissionBatch(this.roots, kind, this.restricted);
    this.flat = this.flatten(this.roots);
  }

  async save() {
    this.saving = true;
    try {
      // 后端清空权限用空串表示；「清空权限」是显式操作，前端不拦截
      await this.admin.savePermission(this.roleId, buildPermissionString(this.roots));
      this.message.success(this.i18n.t('permission.msgSaved'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.saveFailed'));
    } finally {
      this.saving = false;
    }
  }
}
