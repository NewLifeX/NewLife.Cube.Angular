import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { resolveError } from '../../utils/http';
import { blobOf, saveBlob } from '../../utils/download';
import {
  columnFlag,
  normalizeDbList,
  normalizeDiffList,
  normalizeSchemaList,
  precisionText,
  type DbDiffView,
  type DbItemView,
  type DbSchemaTableView,
} from '../../utils/db-schema';
import { TranslatePipe } from '../../utils/translate.pipe';

/**
 * 数据库管理（K-06）。
 *
 * 列表、表/实体结构、模型差异和备份/压缩/下载动作全部复用 DbController
 * 的现有端点；连接串仅展示后端已脱敏的值。
 */
@Component({
  selector: 'app-db-admin',
  standalone: true,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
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
          <h1 class="page-title">{{ 'db.title' | t }}</h1>
          <p class="page-subtitle">{{ 'db.subtitle' | t }}</p>
        </div>
        <button nz-button type="button" (click)="load()" [nzLoading]="loading">{{ 'register.captchaRefresh' | t }}</button>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <nz-card nzSize="small" [nzTitle]="'db.listTitle' | t">
        <nz-spin [nzSpinning]="loading">
          <nz-table [nzData]="databases" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false"
            [nzScroll]="{ x: '1240px' }">
            <thead>
              <tr>
                <th nzWidth="140px">{{ 'common.name' | t }}</th>
                <th nzWidth="360px">{{ 'db.connection' | t }}</th>
                <th nzWidth="110px">{{ 'db.type' | t }}</th>
                <th nzWidth="150px">{{ 'db.version' | t }}</th>
                <th nzWidth="150px">{{ 'db.driver' | t }}</th>
                <th nzWidth="110px">{{ 'db.driverVersion' | t }}</th>
                <th nzWidth="80px" nzAlign="center">{{ 'db.entities' | t }}</th>
                <th nzWidth="80px" nzAlign="center">{{ 'db.tables' | t }}</th>
                <th nzWidth="80px" nzAlign="center">{{ 'db.backups' | t }}</th>
                <th nzWidth="430px">{{ 'common.operation' | t }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of databases; track row.name) {
                <tr>
                  <td>{{ row.name }}</td>
                  <td>
                    <div class="conn-cell">
                      <span class="conn-text" [title]="row.connStr">{{ row.connStr || '-' }}</span>
                      @if (row.connStr) {
                        <button nz-button nzType="link" nzSize="small" (click)="showConnection(row)">{{ 'db.connectionDetail' | t }}</button>
                      }
                    </div>
                  </td>
                  <td>{{ row.typeName || row.type }}</td>
                  <td [title]="row.version">{{ row.version || '-' }}</td>
                  <td [title]="row.driver">{{ row.driver || '-' }}</td>
                  <td>{{ row.driverVersion || '-' }}</td>
                  <td nzAlign="center">
                    <button nz-button nzType="link" nzSize="small" (click)="openSchema('entities', row.name)">{{ row.entities }}</button>
                  </td>
                  <td nzAlign="center">
                    <button nz-button nzType="link" nzSize="small" (click)="openSchema('tables', row.name)">{{ row.tables }}</button>
                  </td>
                  <td nzAlign="center">{{ row.backups }}</td>
                  <td>
                    <button nz-button nzType="link" nzSize="small" data-action="diff" (click)="openDiff(row.name)">{{ 'db.viewDiff' | t }}</button>
                    <button nz-button nzType="link" nzSize="small" data-action="compact" [nzLoading]="acting === row.name + ':compact'"
                      (click)="compact(row.name)">{{ 'db.compact' | t }}</button>
                    <button nz-button nzType="link" nzSize="small" data-action="backup" [nzLoading]="acting === row.name + ':backup'"
                      (click)="backup(row.name, false)">{{ 'db.backup' | t }}</button>
                    <button nz-button nzType="link" nzSize="small" data-action="backup-download" [nzLoading]="acting === row.name + ':compress'"
                      (click)="backup(row.name, true)">{{ 'db.backupAndCompress' | t }}</button>
                    <button nz-button nzType="link" nzSize="small" data-action="download-schema" [nzLoading]="acting === row.name + ':download'"
                      (click)="downloadSchema(row.name)">{{ 'db.downloadSchema' | t }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!databases.length && !loading) {
            <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty>
          }
        </nz-spin>
      </nz-card>

      <nz-modal [(nzVisible)]="connectionVisible" [nzTitle]="('db.connection' | t) + (connectionRow ? ' - ' + connectionRow.name : '')"
        [nzFooter]="null" (nzOnCancel)="connectionVisible = false" [nzWidth]="680">
        <ng-container *nzModalContent>
          @if (connectionRow; as row) {
            <div class="conn-details">
              <div><span class="muted">{{ 'db.type' | t }}</span><span>{{ row.typeName || row.type || '-' }}</span></div>
              <div><span class="muted">{{ 'db.version' | t }}</span><span>{{ row.version || '-' }}</span></div>
              <div><span class="muted">{{ 'db.driver' | t }}</span><span>{{ row.driver || '-' }}</span></div>
              <div><span class="muted">{{ 'db.connection' | t }}</span><code class="conn-full">{{ row.connStr || '-' }}</code></div>
            </div>
            <p class="muted">{{ 'db.connectionMasked' | t }}</p>
            <div style="text-align: right">
              <button nz-button type="button" (click)="connectionVisible = false">{{ 'common.close' | t }}</button>
            </div>
          }
        </ng-container>
      </nz-modal>

      <nz-modal [(nzVisible)]="schemaVisible"
        [nzTitle]="schemaMode === 'tables' ? ('db.tableStructureTitle' | t) : ('db.entityStructureTitle' | t)"
        [nzFooter]="null" (nzOnCancel)="schemaVisible = false" [nzWidth]="960">
        <ng-container *nzModalContent>
          <nz-spin [nzSpinning]="schemaLoading">
            @if (schemas.length > 8) {
              <input nz-input [(ngModel)]="schemaFilter" [placeholder]="'db.filterSchema' | t" style="margin-bottom: 10px" />
            }
            @if (!filteredSchemas.length && !schemaLoading) {
              <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty>
            }
            @for (item of filteredSchemas; track item.tableName) {
              <details class="schema-item">
                <summary>
                  {{ item.displayName || item.name }}
                  <span class="muted">({{ item.tableName }}) [{{ item.count }}]</span>
                </summary>
                <nz-table [nzData]="item.columns" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false"
                  [nzScroll]="{ x: '900px' }">
                  <thead>
                    <tr>
                      <th>{{ 'db.columnName' | t }}</th>
                      <th>{{ 'db.displayName' | t }}</th>
                      <th nzWidth="120px">{{ 'db.dataType' | t }}</th>
                      <th nzWidth="80px" nzAlign="center">{{ 'db.length' | t }}</th>
                      <th nzWidth="100px" nzAlign="center">{{ 'db.precision' | t }}</th>
                      <th nzWidth="60px" nzAlign="center">{{ 'db.keyFlag' | t }}</th>
                      <th nzWidth="70px" nzAlign="center">{{ 'db.nullable' | t }}</th>
                      <th>{{ 'db.description' | t }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (col of item.columns; track col.name) {
                      <tr>
                        <td>{{ col.name }}</td>
                        <td>{{ col.displayName }}</td>
                        <td>{{ col.type }}</td>
                        <td nzAlign="center">{{ col.length || '' }}</td>
                        <td nzAlign="center">{{ precisionText(col) }}</td>
                        <td nzAlign="center">{{ flagOf(col) }}</td>
                        <td nzAlign="center">{{ col.nullable ? '' : 'N' }}</td>
                        <td>{{ col.description }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </details>
            }
          </nz-spin>
          <div style="text-align: right; margin-top: 12px">
            <button nz-button type="button" (click)="schemaVisible = false">{{ 'common.close' | t }}</button>
          </div>
        </ng-container>
      </nz-modal>

      <nz-modal [(nzVisible)]="diffVisible" [nzTitle]="'db.diffTitle' | t" [nzFooter]="null"
        (nzOnCancel)="diffVisible = false" [nzWidth]="820">
        <ng-container *nzModalContent>
          <nz-spin [nzSpinning]="diffLoading">
            @if (!diffs.length && !diffLoading) {
              <nz-empty [nzNotFoundContent]="'db.diffEmpty' | t"></nz-empty>
            }
            @for (item of diffs; track item.tableName) {
              <div class="diff-item">
                <h3>
                  {{ item.name }} <span class="muted">({{ item.tableName }})</span>
                  @if (!item.hasEntityModel) {
                    <nz-tag nzColor="warning">{{ 'db.noEntityModel' | t }}</nz-tag>
                  }
                </h3>
                <p class="muted">{{ 'db.extraColumns' | t }}: {{ item.extraColumns.join(', ') }}</p>
                <pre class="diff-xml">{{ item.xmlFragment }}</pre>
              </div>
            }
          </nz-spin>
          <div style="text-align: right; margin-top: 12px">
            <button nz-button type="button" (click)="diffVisible = false">{{ 'common.close' | t }}</button>
          </div>
        </ng-container>
      </nz-modal>
    </div>
  `,
  styles: [
    `
      .conn-cell {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .conn-text {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .conn-details {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .conn-details > div {
        display: flex;
        gap: 12px;
        align-items: baseline;
      }
      .conn-details .muted {
        flex: 0 0 72px;
      }
      .conn-full {
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .schema-item {
        border-bottom: 1px solid var(--border);
        padding: 6px 0;
      }
      .schema-item summary {
        cursor: pointer;
        padding: 4px 0;
        color: var(--text-1);
      }
      .diff-item {
        padding: 8px 0;
        border-bottom: 1px solid var(--border);
      }
      .diff-item h3 {
        margin: 0 0 6px;
        font-size: var(--fs-body);
      }
      .diff-xml {
        max-height: 240px;
        overflow: auto;
        padding: 10px;
        border-radius: var(--radius-sm);
        background: var(--bg-fill-2);
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-size: 12px;
      }
    `,
  ],
})
export class DbAdminComponent implements OnInit {
  databases: DbItemView[] = [];
  loading = false;
  acting = '';
  errorMessage = '';

  schemaVisible = false;
  schemaLoading = false;
  schemaMode: 'tables' | 'entities' = 'tables';
  schemas: DbSchemaTableView[] = [];
  schemaFilter = '';

  diffVisible = false;
  diffLoading = false;
  diffs: DbDiffView[] = [];

  connectionVisible = false;
  connectionRow: DbItemView | null = null;

  constructor(
    private api: ApiService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  ngOnInit() {
    void this.load();
  }

  private t(key: string, ...args: unknown[]): string {
    return this.i18n.t(key, ...args);
  }

  get filteredSchemas(): DbSchemaTableView[] {
    const keyword = this.schemaFilter.trim().toLowerCase();
    if (!keyword) return this.schemas;
    return this.schemas.filter((item) =>
      `${item.name} ${item.tableName} ${item.displayName}`.toLowerCase().includes(keyword),
    );
  }

  flagOf(col: Parameters<typeof columnFlag>[0]): string {
    return columnFlag(col);
  }

  precisionText(col: Parameters<typeof precisionText>[0]): string {
    return precisionText(col);
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const res = await this.api.api.client.get<{ data?: unknown }>('/api/Admin/Db');
      this.databases = normalizeDbList(res.data);
    } catch (error) {
      this.databases = [];
      this.errorMessage = resolveError(error).message || this.t('common.loadFailed');
    } finally {
      this.loading = false;
    }
  }

  showConnection(row: DbItemView) {
    this.connectionRow = row;
    this.connectionVisible = true;
  }

  async openSchema(mode: 'tables' | 'entities', name: string) {
    this.schemaMode = mode;
    this.schemaVisible = true;
    this.schemaLoading = true;
    this.schemas = [];
    this.schemaFilter = '';
    try {
      const res = await this.api.api.client.get<{ data?: unknown }>(`/api/Admin/Db/${mode}`, { params: { name } });
      this.schemas = normalizeSchemaList(res.data);
    } catch (error) {
      this.schemas = [];
      this.message.error(resolveError(error).message || this.t('common.loadFailed'));
    } finally {
      this.schemaLoading = false;
    }
  }

  async openDiff(name: string) {
    this.diffVisible = true;
    this.diffLoading = true;
    this.diffs = [];
    try {
      const res = await this.api.api.client.get<{ data?: unknown }>('/api/Admin/Db/diff', { params: { name } });
      this.diffs = normalizeDiffList(res.data);
    } catch (error) {
      this.diffs = [];
      this.message.error(resolveError(error).message || this.t('common.loadFailed'));
    } finally {
      this.diffLoading = false;
    }
  }

  async compact(name: string) {
    this.acting = `${name}:compact`;
    try {
      await this.api.api.client.post('/api/Admin/Db/compact', null, { params: { name } });
      this.message.success(this.t('db.compactSuccess'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('db.compactFailed'));
    } finally {
      this.acting = '';
    }
  }

  async backup(name: string, compress: boolean) {
    if (compress && typeof window !== 'undefined' && !window.confirm(this.t('db.compressConfirm'))) return;
    this.acting = `${name}:${compress ? 'compress' : 'backup'}`;
    try {
      if (compress) {
        const res = await this.api.api.client.get('/api/Admin/Db/BackupAndDownload', {
          params: { name },
          responseType: 'blob',
        });
        const blob = blobOf(res);
        if (!blob || blob.size === 0) throw new Error(this.t('db.compressFailed'));
        const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        saveBlob(blob, `${name}_${date}.zip`);
        this.message.success(this.t('db.compressSuccess'));
      } else {
        await this.api.api.client.post('/api/Admin/Db/Backup', { name });
        this.message.success(this.t('db.backupSuccess'));
      }
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t(compress ? 'db.compressFailed' : 'db.backupFailed'));
    } finally {
      this.acting = '';
    }
  }

  async downloadSchema(name: string) {
    this.acting = `${name}:download`;
    try {
      const res = await this.api.api.client.get('/api/Admin/Db/Download', {
        params: { name },
        responseType: 'blob',
      });
      const blob = blobOf(res);
      if (!blob || blob.size === 0) throw new Error(this.t('db.downloadFailed'));
      saveBlob(blob, `${name}.xml`);
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('db.downloadFailed'));
    } finally {
      this.acting = '';
    }
  }
}
