import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { resolveError } from '../../utils/http';
import { sanitizeHtml } from '../../utils/sanitize';
import { TranslatePipe } from '../../utils/translate.pipe';

interface NameValue {
  name: string;
  value: string;
}

interface ProcessRow {
  name: string;
  companyName: string;
  version: string;
  size: number;
  fileName: string;
}

interface AssemblyRow {
  name: string;
  title: string;
  version: string;
  compileTime: string;
  location: string;
}

/**
 * 维护工具（H-06）。
 *
 * 覆盖数据库/模型/值集/通知发送等管理入口，并聚合服务器变量、进程模块、程序集，
 * 提供重启与释放内存（开发模式与系统管理员可用）。
 *
 * 按 SPA-55n 约定：服务器信息是独立的只读页（`/admin/server`，路由 `Admin/Index`），
 * 本页的「维护操作」标签只保留可执行动作，不再充当服务器信息页。
 */
@Component({
  selector: 'app-admin-tools',
  standalone: true,
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzIconModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'tools.title' | t }}</h1>
          <p class="page-subtitle">{{ 'tools.subtitle' | t }}</p>
        </div>
        <div class="page-actions">
          <a nz-button routerLink="/admin/settings/core">{{ 'settings.title' | t }}</a>
          <a nz-button routerLink="/admin/files">{{ 'file.title' | t }}</a>
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <div class="tool-grid section-gap">
        @for (tool of tools; track tool.path) {
          <nz-card nzSize="small" [nzHoverable]="true" class="tool-card">
            <a [routerLink]="tool.path" class="tool-link">
              <span nz-icon [nzType]="tool.icon" class="tool-icon"></span>
              <div>
                <div class="tool-title">{{ tool.titleKey | t }}</div>
                <div class="muted">{{ tool.descriptionKey | t }}</div>
              </div>
            </a>
          </nz-card>
        }
      </div>

      <nz-card nzSize="small">
        <nz-tabs>
          <nz-tab [nzTitle]="'tools.tabServer' | t">
            <nz-table [nzData]="serverVars" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead><tr><th nzWidth="240px">{{ 'common.name' | t }}</th><th>{{ 'common.value' | t }}</th></tr></thead>
              <tbody>
                @for (row of serverVars; track row.name) {
                  <tr><td>{{ row.name }}</td><td class="mono">{{ row.value }}</td></tr>
                }
              </tbody>
            </nz-table>
            @if (!serverVars.length) { <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty> }
          </nz-tab>

          <nz-tab [nzTitle]="'tools.tabModules' | t">
            <nz-spin [nzSpinning]="loadingProcess">
              <nz-table [nzData]="processes" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead><tr><th>{{ 'common.module' | t }}</th><th nzWidth="160px">{{ 'common.version' | t }}</th><th nzWidth="120px">{{ 'common.size' | t }}</th><th>{{ 'common.path' | t }}</th></tr></thead>
                <tbody>
                  @for (row of processes; track row.fileName) {
                    <tr>
                      <td>{{ row.name }}</td>
                      <td>{{ row.version }}</td>
                      <td>{{ row.size / 1024 | number: '1.0-0' }} K</td>
                      <td class="mono">{{ row.fileName }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-spin>
          </nz-tab>

          <nz-tab [nzTitle]="'common.assembly' | t">
            <nz-spin [nzSpinning]="loadingAssembly">
              <nz-table [nzData]="assemblies" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead><tr><th>{{ 'common.assembly' | t }}</th><th nzWidth="160px">{{ 'common.version' | t }}</th><th nzWidth="200px">{{ 'common.buildTime' | t }}</th></tr></thead>
                <tbody>
                  @for (row of assemblies; track row.name) {
                    <tr>
                      <td>{{ row.title || row.name }}</td>
                      <td>{{ row.version }}</td>
                      <td>{{ row.compileTime }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-spin>
          </nz-tab>

          <nz-tab [nzTitle]="'tools.tabMaintenance' | t">
            <div class="danger-zone">
              <nz-alert nzType="warning" [nzMessage]="'tools.warning' | t" nzShowIcon></nz-alert>
              <div class="action-row">
                <button nz-button nzType="primary" [nzLoading]="freeing" (click)="freeMemory()">{{ 'tools.freeMemory' | t }}</button>
                <button nz-button nzType="primary" nzDanger nz-popconfirm [nzPopconfirmTitle]="'tools.restartConfirm' | t" (nzOnConfirm)="restart()">{{ 'tools.restart' | t }}</button>
                <button nz-button (click)="resetLayout()">{{ 'tools.resetLayout' | t }}</button>
                <a nz-button routerLink="/admin/server">{{ 'server.title' | t }}</a>
              </div>
            </div>
          </nz-tab>
        </nz-tabs>
      </nz-card>
    </div>
  `,
  styles: [
    `
      .tool-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: var(--sp-3);
      }
      .tool-link {
        display: flex;
        align-items: flex-start;
        gap: var(--sp-3);
        color: var(--text-1);
      }
      .tool-icon {
        font-size: 22px;
        color: var(--brand);
        margin-top: 2px;
      }
      .tool-title {
        font-weight: 600;
        margin-bottom: 2px;
      }
      .action-row {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
        margin-top: var(--sp-3);
      }
    `,
  ],
})
export class ToolsComponent implements OnInit {
  tools = [
    { path: '/Admin/Db', titleKey: 'tools.entryDb', descriptionKey: 'tools.entryDbDesc', icon: 'database' },
    { path: '/Admin/XCode', titleKey: 'tools.entryModel', descriptionKey: 'tools.entryModelDesc', icon: 'table' },
    { path: '/Admin/Lov', titleKey: 'tools.entryLov', descriptionKey: 'tools.entryLovDesc', icon: 'tag' },
    { path: '/Admin/NotificationSend', titleKey: 'tools.entryNotifySend', descriptionKey: 'tools.entryNotifySendDesc', icon: 'send' },
    { path: '/Admin/NotificationRecord', titleKey: 'tools.entryNotifyRecord', descriptionKey: 'tools.entryNotifyRecordDesc', icon: 'bell' },
    { path: '/Admin/User', titleKey: 'tools.entryUser', descriptionKey: 'tools.entryUserDesc', icon: 'team' },
    { path: '/Admin/Log', titleKey: 'tools.entryLog', descriptionKey: 'tools.entryLogDesc', icon: 'read' },
    { path: '/Admin/Menu', titleKey: 'tools.entryMenu', descriptionKey: 'tools.entryMenuDesc', icon: 'menu' },
    { path: '/Cube/CronJob', titleKey: 'tools.entryCron', descriptionKey: 'tools.entryCronDesc', icon: 'clock-circle' },
    { path: '/Cube/Widget', titleKey: 'tools.entryWidget', descriptionKey: 'tools.entryWidgetDesc', icon: 'appstore' },
  ];
  serverVars: NameValue[] = [];
  processes: ProcessRow[] = [];
  assemblies: AssemblyRow[] = [];
  loadingProcess = false;
  loadingAssembly = false;
  freeing = false;
  errorMessage = '';

  constructor(
    private api: ApiService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  async ngOnInit() {
    await this.loadServer();
  }

  private async loadServer() {
    try {
      const res = await this.api.api.client.get('/api/Admin/Index/ServerVarList');
      const data = (res.data as { data?: { server?: NameValue[]; request?: NameValue[] } })?.data;
      this.serverVars = [
        ...(data?.server ?? []).map((item) => ({ name: String(item.name ?? ''), value: sanitizeHtml(String(item.value ?? '')) })),
        ...(data?.request ?? []).map((item) => ({ name: 'Request.' + item.name, value: String(item.value ?? '') })),
      ];
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.i18n.t('tools.errServerVars');
    }
    void this.loadProcesses();
    void this.loadAssemblies();
  }

  async loadProcesses() {
    this.loadingProcess = true;
    try {
      const res = await this.api.api.client.get('/api/Admin/Index/ProcessList', { params: { model: 'OnlyUser' } });
      const list = (res.data as { data?: ProcessRow[] })?.data ?? [];
      this.processes = list.slice(0, 300);
    } catch {
      this.processes = [];
    } finally {
      this.loadingProcess = false;
    }
  }

  async loadAssemblies() {
    this.loadingAssembly = true;
    try {
      const res = await this.api.api.client.get('/api/Admin/Index/AssemblyList', { params: { model: 'OnlyUser' } });
      this.assemblies = ((res.data as { data?: AssemblyRow[] })?.data ?? []).slice(0, 300);
    } catch {
      this.assemblies = [];
    } finally {
      this.loadingAssembly = false;
    }
  }

  async freeMemory() {
    this.freeing = true;
    try {
      const res = await this.api.api.client.get('/api/Admin/Index/MemoryFree');
      const body = res.data as { message?: string; data?: unknown };
      this.message.success(body?.message || this.i18n.t('tools.msgMemoryFreed'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.failed'));
    } finally {
      this.freeing = false;
    }
  }

  async restart() {
    try {
      await this.api.api.client.post('/api/Admin/Index/Restart');
      this.message.success(this.i18n.t('tools.msgRestarting'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('tools.errRestartFailed'));
    }
  }

  async resetLayout() {
    try {
      await this.api.api.client.post('/api/Admin/Index/ResetWidgetLayout');
      this.message.success(this.i18n.t('tools.msgLayoutReset'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('tools.errResetFailed'));
    }
  }
}
