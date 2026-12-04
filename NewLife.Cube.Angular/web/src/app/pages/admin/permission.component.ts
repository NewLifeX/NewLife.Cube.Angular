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
import { AdminService } from '../../services/admin.service';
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

/**
 * 角色权限树（H-02）。
 *
 * 后端 `/api/Admin/Role/PermissionTree` 返回菜单树与权限位，前端按 6 个权限位
 * 逐节点勾选：父节点联动后代，任一后代勾选自动补父位。保存串格式 `资源Id#掩码`。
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
    NzSpinModule,
    NzTagModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">角色权限</h1>
          <p class="page-subtitle">
            {{ roleName || ('角色 #' + roleId) }} · 已授权 {{ grantedCount }} 个菜单
          </p>
        </div>
        <div class="page-actions">
          <button nz-button routerLink="/admin/settings/core">返回设置中心</button>
          <button nz-button nzType="primary" [nzLoading]="saving" [disabled]="!roots.length" (click)="save()">
            保存权限
          </button>
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <nz-card nzSize="small">
        <nz-spin [nzSpinning]="loading">
          @if (flat.length) {
            <table class="perm-table">
              <thead>
                <tr>
                  <th class="perm-name">菜单</th>
                  @for (flag of flags; track flag.value) {
                    <th>{{ flag.name }}</th>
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
                        <nz-tag class="perm-none">未授权</nz-tag>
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
              <nz-alert nzType="info" nzMessage="该角色尚未授权任何菜单，勾选权限位后保存。" nzShowIcon style="margin-top: 16px"></nz-alert>
            }
          } @else if (!loading) {
            <nz-empty nzNotFoundContent="没有可分配的菜单权限"></nz-empty>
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

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private admin: AdminService,
    private message: NzMessageService,
  ) {}

  get grantedCount(): number {
    return this.flat.filter((node) => node.mask !== 0).length;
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
      this.roots = buildPermissionTree(res.tree ?? []);
      this.flat = this.flatten(this.roots);
    } catch (error) {
      this.errorMessage = resolveError(error).message || '权限树加载失败';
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

  async save() {
    if (!hasAnyPermission(this.roots)) {
      this.message.warning('请至少授予一个权限');
      return;
    }
    this.saving = true;
    try {
      await this.admin.savePermission(this.roleId, buildPermissionString(this.roots));
      this.message.success('权限已保存');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '保存失败');
    } finally {
      this.saving = false;
    }
  }
}
