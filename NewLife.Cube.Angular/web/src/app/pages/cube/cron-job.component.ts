import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Auth } from '@newlifex/cube';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ApiService } from '../../services/api.service';
import { UserService } from '../../services/user.service';
import { formatDateTime } from '../../utils/format';
import { resolveError } from '../../utils/http';

/** 定时作业行（字段名大小写不敏感读取） */
interface CronJobRow {
  id: number;
  name: string;
  displayName: string;
  cron: string;
  method: string;
  argument: string;
  enable: boolean;
  enableLog: boolean;
  lastTime: unknown;
  nextTime: unknown;
  remark: string;
}

/** 编辑表单 */
interface CronJobForm {
  id?: number;
  name: string;
  displayName: string;
  cron: string;
  method: string;
  argument: string;
  enable: boolean;
  enableLog: boolean;
  remark: string;
}

const CRON_PATH = '/Cube/CronJob';

/** 大小写不敏感取值 */
function pick(row: Record<string, unknown> | null | undefined, key: string): unknown {
  if (!row) return undefined;
  const lower = key.toLowerCase();
  for (const name of Object.keys(row)) {
    if (name.toLowerCase() === lower) return row[name];
  }
  return undefined;
}

function text(row: Record<string, unknown>, key: string): string {
  const value = pick(row, key);
  return value == null ? '' : String(value);
}

function toRow(row: Record<string, unknown>): CronJobRow {
  return {
    id: Number(pick(row, 'Id') ?? 0),
    name: text(row, 'Name'),
    displayName: text(row, 'DisplayName'),
    cron: text(row, 'Cron'),
    method: text(row, 'Method'),
    argument: text(row, 'Argument'),
    enable: pick(row, 'Enable') === true || String(pick(row, 'Enable')) === 'true',
    enableLog: pick(row, 'EnableLog') === true || String(pick(row, 'EnableLog')) === 'true',
    lastTime: pick(row, 'LastTime'),
    nextTime: pick(row, 'NextTime'),
    remark: text(row, 'Remark'),
  };
}

/**
 * 定时作业（H-06）。
 *
 * 标准实体路由：GET /api/Cube/CronJob 列表，POST 新增，PUT {id} 修改，DELETE {id} 删除；
 * 立即执行走 POST /api/Cube/CronJob/ExecuteNow/{id}（作业服务调度入口）。
 */
@Component({
  selector: 'app-cron-job',
  standalone: true,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">定时作业</h1>
          <p class="page-subtitle">Cron 调度、启停、立即执行与执行时间。修改后由作业服务自动跟进。</p>
        </div>
        <div class="page-actions">
          <button nz-button type="button" (click)="load()" [nzLoading]="loading"><span nz-icon nzType="reload"></span>刷新</button>
          @if (canAdd) {
            <button nz-button nzType="primary" type="button" (click)="openAdd()"><span nz-icon nzType="plus"></span>新增作业</button>
          }
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="section-gap">
          <button nz-button nzSize="small" type="button" (click)="load()">重试</button>
        </nz-alert>
      }

      <nz-card nzSize="small">
        <nz-spin [nzSpinning]="loading">
          <nz-table [nzData]="rows" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th>名称</th>
                <th nzWidth="170px">Cron</th>
                <th nzWidth="90px">启用</th>
                <th nzWidth="170px">上次执行</th>
                <th nzWidth="170px">下次执行</th>
                <th nzWidth="240px">操作</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows; track row.id) {
                <tr>
                  <td>
                    <div class="job-name">{{ row.displayName || row.name }}</div>
                    @if (row.displayName && row.name) {
                      <div class="muted mono job-key">{{ row.name }}</div>
                    }
                  </td>
                  <td class="mono">{{ row.cron || '—' }}</td>
                  <td>
                    <nz-switch
                      [ngModel]="row.enable"
                      [nzDisabled]="!canEdit"
                      (ngModelChange)="toggle(row, $event)"
                      nzSize="small"
                    ></nz-switch>
                  </td>
                  <td>{{ formatDateTime(row.lastTime) || '—' }}</td>
                  <td>{{ formatDateTime(row.nextTime) || '—' }}</td>
                  <td>
                    <button nz-button nzType="link" nzSize="small" [disabled]="!row.enable" (click)="execute(row)">立即执行</button>
                    @if (canEdit) {
                      <button nz-button nzType="link" nzSize="small" (click)="openEdit(row)">编辑</button>
                    }
                    @if (canDelete) {
                      <button
                        nz-button
                        nzType="link"
                        nzDanger
                        nzSize="small"
                        nz-popconfirm
                        nzPopconfirmTitle="确认删除该作业？不可恢复"
                        (nzOnConfirm)="remove(row)"
                      >删除</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!rows.length && !loading && !errorMessage) {
            <nz-empty nzNotFoundContent="暂无定时作业"></nz-empty>
          }
        </nz-spin>
      </nz-card>

      <nz-modal
        [nzVisible]="formVisible"
        [nzTitle]="form.id ? '编辑作业' : '新增作业'"
        [nzOkLoading]="saving"
        nzOkText="保存"
        nzCancelText="取消"
        (nzOnCancel)="formVisible = false"
        (nzOnOk)="save()"
        [nzWidth]="640"
      >
        <ng-container *nzModalContent>
          @if (formError) {
            <nz-alert nzType="error" [nzMessage]="formError" nzShowIcon class="section-gap"></nz-alert>
          }
          <form nz-form nzLayout="vertical">
            <div class="form-grid">
              <nz-form-item>
                <nz-form-label nzRequired>名称</nz-form-label>
                <nz-form-control>
                  <input nz-input [(ngModel)]="form.name" name="name" placeholder="唯一名称，如 LogArchive" />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>显示名</nz-form-label>
                <nz-form-control>
                  <input nz-input [(ngModel)]="form.displayName" name="displayName" placeholder="界面展示名称" />
                </nz-form-control>
              </nz-form-item>
            </div>
            <nz-form-item>
              <nz-form-label nzRequired>Cron 表达式</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="form.cron" name="cron" placeholder="秒 分 时 日 月 周，如 0 0 2 * * *" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>命令</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="form.method" name="method" placeholder="ICubeJob 类名或静态方法全名" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>参数</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="form.argument" name="argument" placeholder="方法参数（时间、网址、SQL 等）" />
              </nz-form-control>
            </nz-form-item>
            <div class="form-grid">
              <nz-form-item>
                <nz-form-label>启用</nz-form-label>
                <nz-form-control>
                  <nz-switch [(ngModel)]="form.enable" name="enable"></nz-switch>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>启用日志</nz-form-label>
                <nz-form-control>
                  <nz-switch [(ngModel)]="form.enableLog" name="enableLog"></nz-switch>
                </nz-form-control>
              </nz-form-item>
            </div>
            <nz-form-item>
              <nz-form-label>备注</nz-form-label>
              <nz-form-control>
                <textarea nz-input rows="2" [(ngModel)]="form.remark" name="remark" placeholder="用途说明"></textarea>
              </nz-form-control>
            </nz-form-item>
          </form>
        </ng-container>
      </nz-modal>
    </div>
  `,
  styles: [
    `
      .job-name {
        font-weight: 500;
      }
      .job-key {
        font-size: 12px;
      }
      .form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 0 var(--sp-3);
      }
      :host ::ng-deep .ant-form-item {
        margin-bottom: var(--sp-3);
      }
    `,
  ],
})
export class CronJobComponent implements OnInit {
  rows: CronJobRow[] = [];
  loading = false;
  errorMessage = '';
  canAdd = false;
  canEdit = false;
  canDelete = false;

  formVisible = false;
  saving = false;
  formError = '';
  form: CronJobForm = this.emptyForm();

  private readonly busy = new Set<number>();

  constructor(
    private api: ApiService,
    private userService: UserService,
    private message: NzMessageService,
  ) {}

  ngOnInit() {
    const perms = this.userService.getMenuPermission(CRON_PATH);
    this.canAdd = String(Auth.ADD) in perms;
    this.canEdit = String(Auth.EDIT) in perms;
    this.canDelete = String(Auth.DELETE) in perms;
    void this.load();
  }

  formatDateTime = formatDateTime;

  private emptyForm(): CronJobForm {
    return { name: '', displayName: '', cron: '', method: '', argument: '', enable: true, enableLog: true, remark: '' };
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const res = await this.api.page.getList('/Cube/CronJob', { pageIndex: 1, pageSize: 500, sort: 'Id' });
      const list = (res.data ?? []) as Record<string, unknown>[];
      this.rows = list.map(toRow);
    } catch (error) {
      this.errorMessage = resolveError(error).message || '作业列表加载失败';
      this.rows = [];
    } finally {
      this.loading = false;
    }
  }

  /** 启停：PUT 局部更新 enable */
  async toggle(row: CronJobRow, enable: boolean) {
    if (this.busy.has(row.id)) return;
    const previous = row.enable;
    row.enable = enable;
    this.busy.add(row.id);
    try {
      await this.api.page.update('/Cube/CronJob', { enable }, row.id);
      this.message.success(enable ? '作业已启用' : '作业已停用');
    } catch (error) {
      row.enable = previous;
      this.message.error(resolveError(error).message || '操作失败');
    } finally {
      this.busy.delete(row.id);
    }
  }

  /** 立即执行：把下次时间置为当前，唤醒作业服务 */
  async execute(row: CronJobRow) {
    if (this.busy.has(row.id)) return;
    this.busy.add(row.id);
    try {
      const res = await this.api.api.client.post(`/api/Cube/CronJob/ExecuteNow/${row.id}`);
      const body = res.data as { message?: string } | undefined;
      this.message.success(body?.message || '已加入执行队列');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '执行失败');
    } finally {
      this.busy.delete(row.id);
    }
  }

  openAdd() {
    this.form = this.emptyForm();
    this.formError = '';
    this.formVisible = true;
  }

  openEdit(row: CronJobRow) {
    this.form = {
      id: row.id,
      name: row.name,
      displayName: row.displayName,
      cron: row.cron,
      method: row.method,
      argument: row.argument,
      enable: row.enable,
      enableLog: row.enableLog,
      remark: row.remark,
    };
    this.formError = '';
    this.formVisible = true;
  }

  async save() {
    if (this.saving) return;
    const name = (this.form.name ?? '').trim();
    const cron = (this.form.cron ?? '').trim();
    if (!name || !cron) {
      this.formError = '名称与 Cron 表达式为必填项';
      return;
    }
    this.saving = true;
    this.formError = '';
    const data: Record<string, unknown> = {
      name,
      displayName: this.form.displayName,
      cron,
      method: this.form.method,
      argument: this.form.argument,
      enable: this.form.enable,
      enableLog: this.form.enableLog,
      remark: this.form.remark,
    };
    try {
      if (this.form.id) await this.api.page.update('/Cube/CronJob', data, this.form.id);
      else await this.api.page.add('/Cube/CronJob', data);
      this.message.success(this.form.id ? '作业已保存' : '作业已创建');
      this.formVisible = false;
      await this.load();
    } catch (error) {
      this.formError = resolveError(error).message || '保存失败';
    } finally {
      this.saving = false;
    }
  }

  async remove(row: CronJobRow) {
    try {
      await this.api.page.remove('/Cube/CronJob', row.id);
      this.message.success('作业已删除');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '删除失败');
    }
  }
}
