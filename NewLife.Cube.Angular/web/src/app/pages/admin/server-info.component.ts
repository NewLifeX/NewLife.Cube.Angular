import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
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
  /** 文件版本（后端 fileVersion） */
  fileVersion: string;
  /** 程序集版本（后端 version） */
  version: string;
  compileTime: string;
  location: string;
}

/**
 * 服务器信息（SPA-65 / 约定项 SPA-55n）。
 *
 * 展示服务器变量、进程模块与程序集，按权限控制访问。
 * 按 SPA-55n 约定：**不再提供内存回收与重启系统**，诊断统一由 AI 助手承担；
 * 维护类操作已并入「维护工具」页，本页只读。
 */
@Component({
  selector: 'app-server-info',
  standalone: true,
  imports: [
    DecimalPipe,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzIconModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'server.title' | t }}</h1>
          <p class="page-subtitle">{{ 'server.subtitle' | t }}</p>
        </div>
        <div class="page-actions">
          <button nz-button type="button" [nzLoading]="loading" (click)="reload()">
            <span nz-icon nzType="reload"></span>{{ 'common.retry' | t }}</button>
          <a nz-button routerLink="/admin/tools">{{ 'tools.title' | t }}</a>
        </div>
      </div>

      @if (denied) {
        <nz-alert nzType="warning" [nzMessage]="'server.noPermission' | t" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      } @else if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      @if (overviewRows.length) {
        <nz-card nzSize="small" style="margin-bottom: 16px">
          <nz-descriptions nzSize="small" [nzColumn]="2" nzBordered>
            @for (row of overviewRows; track row.key) {
              <nz-descriptions-item [nzTitle]="row.labelKey | t">{{ row.value }}</nz-descriptions-item>
            }
          </nz-descriptions>
        </nz-card>
      }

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

          <nz-tab [nzTitle]="'serverInfo.session' | t">
            <nz-table [nzData]="sessions" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead><tr><th nzWidth="240px">{{ 'common.name' | t }}</th><th>{{ 'common.value' | t }}</th></tr></thead>
              <tbody>
                @for (row of sessions; track $index) {
                  <tr><td>{{ row.name }}</td><td class="mono">{{ row.value }}</td></tr>
                }
              </tbody>
            </nz-table>
            @if (!sessions.length) { <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty> }
          </nz-tab>

          <nz-tab [nzTitle]="'serverInfo.cache' | t">
            <p class="cache-summary">{{ 'serverInfo.cache' | t }}: <b>{{ cacheCount }}</b></p>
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
              @if (!processes.length && !loadingProcess) { <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty> }
            </nz-spin>
          </nz-tab>

          <nz-tab [nzTitle]="'common.assembly' | t">
            <nz-spin [nzSpinning]="loadingAssembly">
              <nz-table [nzData]="assemblies" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead><tr><th>{{ 'common.assembly' | t }}</th><th nzWidth="160px">{{ 'common.version' | t }}</th><th nzWidth="200px">{{ 'common.buildTime' | t }}</th></tr></thead>
                <tbody>
                  @for (row of assemblies; track row.name + row.location) {
                    <tr>
                      <td>{{ row.title || row.name }}</td>
                      <td>{{ row.fileVersion || row.version }}</td>
                      <td>{{ row.compileTime }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
              @if (!assemblies.length && !loadingAssembly) { <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty> }
            </nz-spin>
          </nz-tab>
        </nz-tabs>
      </nz-card>
    </div>
  `,
})
export class ServerInfoComponent implements OnInit {
  serverVars: NameValue[] = [];
  processes: ProcessRow[] = [];
  assemblies: AssemblyRow[] = [];
  overview: Record<string, unknown> = {};
  sessions: NameValue[] = [];
  cacheCount = 0;
  loading = false;
  loadingProcess = false;
  loadingAssembly = false;
  errorMessage = '';
  /** 无权限访问（HTTP 403） */
  denied = false;

  constructor(
    private readonly api: ApiService,
    private readonly i18n: I18nService,
  ) {}

  async ngOnInit() {
    await this.reload();
  }

  async reload() {
    this.loading = true;
    this.errorMessage = '';
    this.denied = false;
    try {
      const [mainRes, varRes, sessionRes, cacheRes] = await Promise.all([
        this.api.api.client.get('/api/Admin/Index/Main'),
        this.api.api.client.get('/api/Admin/Index/ServerVarList'),
        this.api.api.client.get('/api/Admin/Index/SessionList'),
        this.api.api.client.get('/api/Admin/Index/CacheList'),
      ]);
      this.overview = ((mainRes.data as { data?: Record<string, unknown> })?.data ?? {}) as Record<string, unknown>;
      const data = (varRes.data as { data?: { server?: NameValue[]; request?: NameValue[] } })?.data;
      this.serverVars = [
        ...(data?.server ?? []).map((item) => ({ name: String(item.name ?? ''), value: sanitizeHtml(String(item.value ?? '')) })),
        ...(data?.request ?? []).map((item) => ({ name: 'Request.' + item.name, value: String(item.value ?? '') })),
      ];
      const sessionBody = (sessionRes.data as { data?: { items?: NameValue[]; extra?: NameValue[] } })?.data ?? {};
      this.sessions = [...(sessionBody.items ?? []), ...(sessionBody.extra ?? [])].map((item) => ({
        name: String(item.name ?? ''),
        value: String(item.value ?? ''),
      }));
      this.cacheCount = Number((cacheRes.data as { data?: { count?: number } })?.data?.count ?? 0) || 0;
    } catch (error) {
      // 服务器信息只对系统管理员开放：403 显式提示「需要系统管理员权限」，而不是笼统的加载失败
      const status = (error as { status?: number })?.status
        ?? (error as { response?: { status?: number } })?.response?.status
        ?? 0;
      if (status === 403) this.denied = true;
      else this.errorMessage = resolveError(error).message || this.i18n.t('tools.errServerVars');
    } finally {
      this.loading = false;
    }
    void this.loadProcesses();
    void this.loadAssemblies();
  }

  /** 服务器概览：系统、主机、操作系统、处理器、内存、时间 */
  get overviewRows(): { key: string; labelKey: string; value: string }[] {
    const s = this.overview;
    if (!s || !Object.keys(s).length) return [];
    const text = (value: unknown) => (value === null || value === undefined || value === '' ? '-' : String(value));
    const mb = (value: unknown) => {
      const number = Number(value);
      return Number.isFinite(number) && number > 0 ? `${number.toLocaleString()} MB` : '-';
    };
    const rate = Number(s['cpuRate'] ?? 0);
    return [
      { key: 'application', labelKey: 'serverInfo.application', value: text(s['applicationTitle'] || s['application']) },
      { key: 'system', labelKey: 'serverInfo.system', value: text(s['system']) },
      { key: 'path', labelKey: 'serverInfo.path', value: text(s['path']) },
      { key: 'host', labelKey: 'serverInfo.host', value: text(s['host']) },
      { key: 'local', labelKey: 'serverInfo.local', value: text(s['local']) },
      { key: 'remote', labelKey: 'serverInfo.remote', value: text(s['remote']) },
      { key: 'machineUser', labelKey: 'serverInfo.machineUser', value: text(s['machineUser']) },
      { key: 'machineProduct', labelKey: 'serverInfo.machineProduct', value: text(s['machineProduct']) },
      { key: 'machineId', labelKey: 'serverInfo.machineId', value: text(s['machineId']) },
      { key: 'os', labelKey: 'serverInfo.os', value: text(s['os']) },
      { key: 'osVersion', labelKey: 'serverInfo.osVersion', value: text(s['osVersion']) },
      { key: 'processor', labelKey: 'serverInfo.processor', value: text(s['processor']) },
      { key: 'processorCount', labelKey: 'serverInfo.processorCount', value: text(s['processorCount']) },
      { key: 'cpuRate', labelKey: 'serverInfo.cpuRate', value: Number.isFinite(rate) && rate > 0 ? `${(rate * 100).toFixed(1)}%` : '-' },
      { key: 'temperature', labelKey: 'serverInfo.temperature', value: Number(s['temperature'] ?? 0) > 0 ? `${s['temperature']} ℃` : '-' },
      { key: 'totalMemory', labelKey: 'serverInfo.totalMemory', value: mb(s['totalMemory']) },
      { key: 'availableMemory', labelKey: 'serverInfo.availableMemory', value: mb(s['availableMemory']) },
      { key: 'workingSet', labelKey: 'serverInfo.workingSet', value: mb(s['workingSet']) },
      { key: 'privateMemory', labelKey: 'serverInfo.privateMemory', value: mb(s['privateMemory']) },
      { key: 'gcMemory', labelKey: 'serverInfo.gcMemory', value: mb(s['gcMemory']) },
      { key: 'version', labelKey: 'serverInfo.version', value: text(s['version']) },
      { key: 'dotnetVersion', labelKey: 'serverInfo.dotnetVersion', value: text(s['runtimeVersion']) },
      { key: 'openTime', labelKey: 'serverInfo.openTime', value: text(s['openTime']) },
      { key: 'serverTime', labelKey: 'serverInfo.serverTime', value: text(s['serverTime']) },
      { key: 'startedAt', labelKey: 'serverInfo.startedAt', value: text(s['startedAt']) },
      { key: 'gc', labelKey: 'serverInfo.gc', value: text(s['gc']) },
      { key: 'cache', labelKey: 'serverInfo.cache', value: String(this.cacheCount) },
    ];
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
}
