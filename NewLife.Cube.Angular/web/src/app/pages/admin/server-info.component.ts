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
      const res = await this.api.api.client.get('/api/Admin/Index/ServerVarList');
      const data = (res.data as { data?: { server?: NameValue[]; request?: NameValue[] } })?.data;
      this.serverVars = [
        ...(data?.server ?? []).map((item) => ({ name: String(item.name ?? ''), value: sanitizeHtml(String(item.value ?? '')) })),
        ...(data?.request ?? []).map((item) => ({ name: 'Request.' + item.name, value: String(item.value ?? '') })),
      ];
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
