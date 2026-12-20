import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { resolveError } from '../../utils/http';
import { TranslatePipe } from '../../utils/translate.pipe';

interface LovRow {
  id: string;
  lovCode: string;
  name: string;
  type: string;
  source: string;
  enabled: boolean;
  valueField?: string;
  labelField?: string;
  remark?: string;
  createTime?: string;
}

interface LovForm {
  lovCode: string;
  name: string;
  type: string;
  valueField: string;
  labelField: string;
  enabled: boolean;
  remark: string;
}

/**
 * 值集管理（H-06）。
 *
 * 手工名值定义支持新增/编辑/删除；配置弹窗读取 Lov/GetConfig，
 * 用完整 JSON 编辑 enumItems / listConfig / searchFields / tableColumns 后调用 SaveConfig。
 */
@Component({
  selector: 'app-lov-admin',
  standalone: true,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'lovAdmin.title' | t }}</h1>
          <p class="page-subtitle">{{ 'lovAdmin.subtitle' | t }}</p>
        </div>
        <button nz-button nzType="primary" type="button" data-action="add" (click)="openAdd()">
          <span nz-icon nzType="plus"></span>{{ 'common.add' | t }}
        </button>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <nz-card nzSize="small">
        <form nz-form nzLayout="inline" class="search-bar" (ngSubmit)="search()">
          <nz-form-item>
            <nz-form-control>
              <input nz-input name="q" [(ngModel)]="keyword" [placeholder]="'lovAdmin.keywordHint' | t" style="width: 240px" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-control>
              <nz-select name="typeFilter" [(ngModel)]="typeFilter" [nzAllowClear]="true" [nzPlaceHolder]="'lovAdmin.type' | t" style="width: 140px">
                <nz-option nzValue="ENUM" [nzLabel]="'lovAdmin.typeEnum' | t"></nz-option>
                <nz-option nzValue="LIST" [nzLabel]="'lovAdmin.typeList' | t"></nz-option>
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <button nz-button nzType="primary" type="submit">{{ 'common.search' | t }}</button>
            <button nz-button type="button" (click)="reset()">{{ 'common.reset' | t }}</button>
          </nz-form-item>
        </form>

        <nz-table [nzData]="rows" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false"
          [nzScroll]="{ x: '900px' }" [nzLoading]="loading">
          <thead>
            <tr>
              <th nzWidth="220px">{{ 'lovAdmin.code' | t }}</th>
              <th>{{ 'common.name' | t }}</th>
              <th nzWidth="100px">{{ 'lovAdmin.type' | t }}</th>
              <th nzWidth="110px">{{ 'lovAdmin.source' | t }}</th>
              <th nzWidth="80px" nzAlign="center">{{ 'common.enable' | t }}</th>
              <th nzWidth="170px">{{ 'lovAdmin.createTime' | t }}</th>
              <th nzWidth="230px">{{ 'common.operation' | t }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows; track row.id) {
              <tr>
                <td>
                  <nz-tag [nzColor]="row.type === 'ENUM' ? 'blue' : 'green'">{{ row.type }}</nz-tag>
                  <code>{{ row.lovCode }}</code>
                </td>
                <td>{{ row.name }}</td>
                <td>{{ row.type }}</td>
                <td>
                  <nz-tag>{{ row.source === 'AUTO' ? ('lovAdmin.sourceAuto' | t) : ('lovAdmin.sourceManual' | t) }}</nz-tag>
                </td>
                <td nzAlign="center">
                  <nz-tag [nzColor]="row.enabled ? 'success' : 'error'">{{ row.enabled ? ('common.yes' | t) : ('common.no' | t) }}</nz-tag>
                </td>
                <td>{{ row.createTime || '' }}</td>
                <td>
                  <button nz-button nzType="link" nzSize="small" (click)="openEdit(row)">{{ 'common.edit' | t }}</button>
                  <button nz-button nzType="link" nzSize="small" data-action="config" (click)="openConfig(row)">{{ 'lovAdmin.config' | t }}</button>
                  <button nz-button nzType="link" nzSize="small" nzDanger data-action="delete" (click)="remove(row)">{{ 'common.delete' | t }}</button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (!rows.length && !loading) {
          <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty>
        }
        <nz-pagination style="margin-top: 12px; text-align: right" [nzPageIndex]="pageIndex" [nzPageSize]="pageSize"
          [nzTotal]="total" [nzShowSizeChanger]="true" [nzPageSizeOptions]="[10, 20, 50]"
          (nzPageIndexChange)="onPageIndexChange($event)" (nzPageSizeChange)="onPageSizeChange($event)">
        </nz-pagination>
      </nz-card>

      <nz-modal [(nzVisible)]="dialogVisible" [nzTitle]="(editingId ? 'common.edit' : 'common.add') | t"
        [nzFooter]="null" (nzOnCancel)="dialogVisible = false" [nzWidth]="600">
        <ng-container *nzModalContent>
          <form nz-form nzLayout="vertical">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'lovAdmin.code' | t }}</nz-form-label>
              <nz-form-control>
                <input nz-input name="lovCode" [(ngModel)]="form.lovCode" [placeholder]="'lovAdmin.codeHint' | t" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'common.name' | t }}</nz-form-label>
              <nz-form-control><input nz-input name="name" [(ngModel)]="form.name" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'lovAdmin.type' | t }}</nz-form-label>
              <nz-form-control>
                <nz-select name="type" [(ngModel)]="form.type" style="width: 100%">
                  <nz-option nzValue="ENUM" [nzLabel]="'lovAdmin.typeEnum' | t"></nz-option>
                  <nz-option nzValue="LIST" [nzLabel]="'lovAdmin.typeList' | t"></nz-option>
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'lovAdmin.valueField' | t }}</nz-form-label>
              <nz-form-control><input nz-input name="valueField" [(ngModel)]="form.valueField" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'lovAdmin.labelField' | t }}</nz-form-label>
              <nz-form-control><input nz-input name="labelField" [(ngModel)]="form.labelField" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-control>
                <label nz-checkbox name="enabled" [(ngModel)]="form.enabled">{{ 'common.enable' | t }}</label>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'lovAdmin.remark' | t }}</nz-form-label>
              <nz-form-control><input nz-input name="remark" [(ngModel)]="form.remark" /></nz-form-control>
            </nz-form-item>
          </form>
          <div style="text-align: right">
            <button nz-button type="button" style="margin-right: 8px" (click)="dialogVisible = false">{{ 'common.cancel' | t }}</button>
            <button nz-button nzType="primary" type="button" [nzLoading]="saving" (click)="save()">{{ 'common.save' | t }}</button>
          </div>
        </ng-container>
      </nz-modal>

      <nz-modal [(nzVisible)]="configVisible" [nzTitle]="'lovAdmin.configTitle' | t"
        [nzFooter]="null" (nzOnCancel)="configVisible = false" [nzWidth]="860">
        <ng-container *nzModalContent>
          <nz-spin [nzSpinning]="configLoading">
            <p class="muted">{{ 'lovAdmin.configHint' | t }}</p>
            <textarea nz-input name="configJson" rows="22" [(ngModel)]="configText" class="config-json"></textarea>
          </nz-spin>
          <div style="text-align: right; margin-top: 12px">
            <button nz-button type="button" style="margin-right: 8px" (click)="configVisible = false">{{ 'common.cancel' | t }}</button>
            <button nz-button nzType="primary" type="button" [nzLoading]="configSaving" [disabled]="configLoading" (click)="saveConfig()">{{ 'common.save' | t }}</button>
          </div>
        </ng-container>
      </nz-modal>
    </div>
  `,
  styles: [
    `
      .search-bar nz-form-item {
        margin-bottom: 8px;
      }
      .config-json {
        width: 100%;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 12px;
      }
    `,
  ],
})
export class LovAdminComponent implements OnInit {
  rows: LovRow[] = [];
  total = 0;
  pageIndex = 1;
  pageSize = 10;
  keyword = '';
  typeFilter = '';
  loading = false;
  errorMessage = '';

  dialogVisible = false;
  editingId: string | null = null;
  saving = false;
  form: LovForm = this.emptyForm();

  configVisible = false;
  configId = '';
  configLoading = false;
  configSaving = false;
  configText = '';

  constructor(
    private api: ApiService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  ngOnInit() {
    void this.load();
  }

  private t(key: string): string {
    return this.i18n.t(key);
  }

  private emptyForm(): LovForm {
    return { lovCode: '', name: '', type: 'ENUM', valueField: 'id', labelField: 'name', enabled: true, remark: '' };
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const res = await this.api.api.client.get('/api/Admin/Lov', {
        params: {
          pageIndex: this.pageIndex,
          pageSize: this.pageSize,
          Q: this.keyword.trim() || undefined,
          type: this.typeFilter || undefined,
        },
      });
      const body = res.data as { data?: LovRow[]; page?: { totalCount?: number } };
      this.rows = Array.isArray(body.data) ? body.data : [];
      this.total = Number(body.page?.totalCount) || 0;
    } catch (error) {
      this.rows = [];
      this.total = 0;
      this.errorMessage = resolveError(error).message || this.t('common.loadFailed');
    } finally {
      this.loading = false;
    }
  }

  search() {
    this.pageIndex = 1;
    void this.load();
  }

  reset() {
    this.keyword = '';
    this.typeFilter = '';
    this.pageIndex = 1;
    void this.load();
  }

  onPageIndexChange(index: number) {
    this.pageIndex = index;
    void this.load();
  }

  onPageSizeChange(size: number) {
    this.pageSize = size;
    this.pageIndex = 1;
    void this.load();
  }

  openAdd() {
    this.editingId = null;
    this.form = this.emptyForm();
    this.dialogVisible = true;
  }

  openEdit(row: LovRow) {
    this.editingId = row.id;
    this.form = {
      lovCode: row.lovCode || '',
      name: row.name || '',
      type: row.type || 'ENUM',
      valueField: row.valueField || 'id',
      labelField: row.labelField || 'name',
      enabled: row.enabled !== false,
      remark: row.remark || '',
    };
    this.dialogVisible = true;
  }

  async save() {
    if (this.saving) return;
    const code = this.form.lovCode.trim().replace(/^(Enum\.|List\.)/i, '');
    if (!code || !this.form.name.trim()) {
      this.message.warning(this.t('lovAdmin.codeNameRequired'));
      return;
    }
    const prefix = this.form.type === 'ENUM' ? 'Enum.' : 'List.';
    const body = { ...this.form, lovCode: prefix + code };
    this.saving = true;
    try {
      if (this.editingId) {
        await this.api.api.client.put(`/api/Admin/Lov/${encodeURIComponent(this.editingId)}`, { ...body, id: this.editingId });
        this.message.success(this.t('common.success'));
      } else {
        await this.api.api.client.post('/api/Admin/Lov', body);
        this.message.success(this.t('common.success'));
      }
      this.dialogVisible = false;
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.saveFailed'));
    } finally {
      this.saving = false;
    }
  }

  async remove(row: LovRow) {
    if (!window.confirm(this.t('lovAdmin.deleteConfirm').replace('{0}', row.lovCode))) return;
    try {
      await this.api.api.client.delete(`/api/Admin/Lov/${encodeURIComponent(row.id)}`);
      this.message.success(this.t('common.success'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.failed'));
    }
  }

  async openConfig(row: LovRow) {
    this.configId = row.id;
    this.configVisible = true;
    this.configLoading = true;
    this.configText = '';
    try {
      const res = await this.api.api.client.get('/api/Admin/Lov/GetConfig', { params: { id: row.id } });
      const raw = res.data as Record<string, unknown>;
      const config = (raw?.data && typeof raw.data === 'object' ? raw.data : raw) as Record<string, unknown>;
      this.configText = JSON.stringify(config, null, 2);
    } catch (error) {
      this.configVisible = false;
      this.message.error(resolveError(error).message || this.t('common.loadFailed'));
    } finally {
      this.configLoading = false;
    }
  }

  async saveConfig() {
    if (this.configSaving) return;
    let config: Record<string, unknown>;
    try {
      config = JSON.parse(this.configText) as Record<string, unknown>;
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('invalid');
    } catch {
      this.message.error(this.t('lovAdmin.configInvalid'));
      return;
    }
    this.configSaving = true;
    try {
      await this.api.api.client.post('/api/Admin/Lov/SaveConfig', { ...config, id: this.configId });
      this.message.success(this.t('common.success'));
      this.configVisible = false;
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.saveFailed'));
    } finally {
      this.configSaving = false;
    }
  }
}
