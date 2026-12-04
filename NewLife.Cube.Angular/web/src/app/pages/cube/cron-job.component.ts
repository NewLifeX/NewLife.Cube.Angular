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
import { I18nService } from '../../services/i18n.service';
import { UserService } from '../../services/user.service';
import { formatDateTime } from '../../utils/format';
import { resolveError } from '../../utils/http';
import { TranslatePipe } from '../../utils/translate.pipe';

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
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'tools.entryCron' | t }}</h1>
          <p class="page-subtitle">{{ 'cron.subtitle' | t }}</p>
        </div>
        <div class="page-actions">
          <button nz-button type="button" (click)="load()" [nzLoading]="loading"><span nz-icon nzType="reload"></span>{{ 'register.captchaRefresh' | t }}</button>
          @if (canAdd) {
            <button nz-button nzType="primary" type="button" (click)="openAdd()"><span nz-icon nzType="plus"></span>{{ 'cron.add' | t }}</button>
          }
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="section-gap">
          <button nz-button nzSize="small" type="button" (click)="load()">{{ 'common.retry' | t }}</button>
        </nz-alert>
      }

      <nz-card nzSize="small">
        <nz-spin [nzSpinning]="loading">
          <nz-table [nzData]="rows" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th>{{ 'common.name' | t }}</th>
                <th nzWidth="170px">Cron</th>
                <th nzWidth="90px">{{ 'common.enable' | t }}</th>
                <th nzWidth="170px">{{ 'cron.lastRun' | t }}</th>
                <th nzWidth="170px">{{ 'cron.nextRun' | t }}</th>
                <th nzWidth="240px">{{ 'common.operation' | t }}</th>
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
                    <button nz-button nzType="link" nzSize="small" [disabled]="!row.enable" (click)="execute(row)">{{ 'cron.runNow' | t }}</button>
                    @if (canEdit) {
                      <button nz-button nzType="link" nzSize="small" (click)="openEdit(row)">{{ 'common.edit' | t }}</button>
                    }
                    @if (canDelete) {
                      <button
                        nz-button
                        nzType="link"
                        nzDanger
                        nzSize="small"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'cron.deleteConfirm' | t"
                        (nzOnConfirm)="remove(row)"
                      >{{ 'permission.flagDelete' | t }}</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!rows.length && !loading && !errorMessage) {
            <nz-empty [nzNotFoundContent]="'cron.empty' | t"></nz-empty>
          }
        </nz-spin>
      </nz-card>

      <nz-modal
        [nzVisible]="formVisible"
        [nzTitle]="form.id ? ('cron.editTitle' | t) : ('cron.add' | t)"
        [nzOkLoading]="saving"
        [nzOkText]="'common.save' | t"
        [nzCancelText]="'common.cancel' | t"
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
                <nz-form-label nzRequired>{{ 'common.name' | t }}</nz-form-label>
                <nz-form-control>
                  <input nz-input [(ngModel)]="form.name" name="name" [placeholder]="'cron.namePlaceholder' | t" />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'cron.displayName' | t }}</nz-form-label>
                <nz-form-control>
                  <input nz-input [(ngModel)]="form.displayName" name="displayName" [placeholder]="'cron.displayNamePlaceholder' | t" />
                </nz-form-control>
              </nz-form-item>
            </div>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'cron.cron' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="form.cron" name="cron" [placeholder]="'cron.cronPlaceholder' | t" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'cron.command' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="form.method" name="method" [placeholder]="'cron.commandPlaceholder' | t" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'cron.argument' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="form.argument" name="argument" [placeholder]="'cron.argumentPlaceholder' | t" />
              </nz-form-control>
            </nz-form-item>
            <div class="form-grid">
              <nz-form-item>
                <nz-form-label>{{ 'common.enable' | t }}</nz-form-label>
                <nz-form-control>
                  <nz-switch [(ngModel)]="form.enable" name="enable"></nz-switch>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'cron.enableLog' | t }}</nz-form-label>
                <nz-form-control>
                  <nz-switch [(ngModel)]="form.enableLog" name="enableLog"></nz-switch>
                </nz-form-control>
              </nz-form-item>
            </div>
            <nz-form-item>
              <nz-form-label>{{ 'common.remark' | t }}</nz-form-label>
              <nz-form-control>
                <textarea nz-input rows="2" [(ngModel)]="form.remark" name="remark" [placeholder]="'cron.remarkPlaceholder' | t"></textarea>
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
    private i18n: I18nService,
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
      this.errorMessage = resolveError(error).message || this.i18n.t('cron.errLoadFailed');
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
      this.message.success(enable ? this.i18n.t('cron.msgEnabled') : this.i18n.t('cron.msgDisabled'));
    } catch (error) {
      row.enable = previous;
      this.message.error(resolveError(error).message || this.i18n.t('common.failed'));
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
      this.message.success(body?.message || this.i18n.t('cron.msgQueued'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('cron.errExecFailed'));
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
      this.formError = this.i18n.t('cron.errFormRequired');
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
      this.message.success(this.form.id ? this.i18n.t('cron.msgSaved') : this.i18n.t('cron.msgCreated'));
      this.formVisible = false;
      await this.load();
    } catch (error) {
      this.formError = resolveError(error).message || this.i18n.t('common.saveFailed');
    } finally {
      this.saving = false;
    }
  }

  async remove(row: CronJobRow) {
    try {
      await this.api.page.remove('/Cube/CronJob', row.id);
      this.message.success(this.i18n.t('cron.msgDeleted'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.deleteFailed'));
    }
  }
}
