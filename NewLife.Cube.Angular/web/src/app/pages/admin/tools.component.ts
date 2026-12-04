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
import { resolveError } from '../../utils/http';
import { sanitizeHtml } from '../../utils/sanitize';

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
 * 覆盖数据库/模型/值集/通知发送等管理入口，并聚合服务器变量、进程模块、程序集、
 * 重启与释放内存（开发模式与系统管理员可用）。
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
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">维护工具</h1>
          <p class="page-subtitle">数据库、模型、值集、通知与服务器运行信息</p>
        </div>
        <div class="page-actions">
          <a nz-button routerLink="/admin/settings/core">设置中心</a>
          <a nz-button routerLink="/admin/files">文件管理</a>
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
                <div class="tool-title">{{ tool.title }}</div>
                <div class="muted">{{ tool.description }}</div>
              </div>
            </a>
          </nz-card>
        }
      </div>

      <nz-card nzSize="small">
        <nz-tabs>
          <nz-tab nzTitle="服务器变量">
            <nz-table [nzData]="serverVars" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
              <thead><tr><th nzWidth="240px">名称</th><th>值</th></tr></thead>
              <tbody>
                @for (row of serverVars; track row.name) {
                  <tr><td>{{ row.name }}</td><td class="mono">{{ row.value }}</td></tr>
                }
              </tbody>
            </nz-table>
            @if (!serverVars.length) { <nz-empty nzNotFoundContent="暂无数据"></nz-empty> }
          </nz-tab>

          <nz-tab nzTitle="进程模块">
            <nz-spin [nzSpinning]="loadingProcess">
              <nz-table [nzData]="processes" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead><tr><th>模块</th><th nzWidth="160px">版本</th><th nzWidth="120px">大小</th><th>路径</th></tr></thead>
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

          <nz-tab nzTitle="程序集">
            <nz-spin [nzSpinning]="loadingAssembly">
              <nz-table [nzData]="assemblies" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead><tr><th>程序集</th><th nzWidth="160px">版本</th><th nzWidth="200px">编译时间</th></tr></thead>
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

          <nz-tab nzTitle="维护操作">
            <div class="danger-zone">
              <nz-alert nzType="warning" nzMessage="以下操作会影响运行中的站点，仅开发模式与系统管理员可用。" nzShowIcon></nz-alert>
              <div class="action-row">
                <button nz-button nzType="primary" [nzLoading]="freeing" (click)="freeMemory()">释放内存</button>
                <button nz-button nzType="primary" nzDanger nz-popconfirm nzPopconfirmTitle="重启站点后当前连接会断开，确认继续？" (nzOnConfirm)="restart()">重启站点</button>
                <button nz-button (click)="resetLayout()">重置工作台布局</button>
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
    { path: '/Admin/Db', title: '数据库表', description: '查看数据表与执行 SQL', icon: 'database' },
    { path: '/Admin/XCode', title: '实体模型', description: '实体元数据与结构', icon: 'table' },
    { path: '/Admin/Lov', title: '值集', description: '枚举与数据字典', icon: 'tag' },
    { path: '/Admin/NotificationSend', title: '通知发送', description: '向用户/角色发送站内信', icon: 'send' },
    { path: '/Admin/NotificationRecord', title: '通知记录', description: '发送与投递记录', icon: 'bell' },
    { path: '/Admin/User', title: '用户管理', description: '用户、角色与在线状态', icon: 'team' },
    { path: '/Admin/Log', title: '系统日志', description: '操作与异常日志', icon: 'read' },
    { path: '/Admin/Menu', title: '菜单管理', description: '菜单树与权限位', icon: 'menu' },
    { path: '/Cube/CronJob', title: '定时作业', description: 'Cron 调度、启停与立即执行', icon: 'clock-circle' },
    { path: '/Cube/Widget', title: '工作台部件', description: '部件启停、分组与排序', icon: 'appstore' },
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
      this.errorMessage = resolveError(error).message || '服务器变量加载失败';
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
      this.message.success(body?.message || '内存已释放');
    } catch (error) {
      this.message.error(resolveError(error).message || '操作失败');
    } finally {
      this.freeing = false;
    }
  }

  async restart() {
    try {
      await this.api.api.client.post('/api/Admin/Index/Restart');
      this.message.success('站点正在重启');
    } catch (error) {
      this.message.error(resolveError(error).message || '重启失败');
    }
  }

  async resetLayout() {
    try {
      await this.api.api.client.post('/api/Admin/Index/ResetWidgetLayout');
      this.message.success('工作台布局已重置');
    } catch (error) {
      this.message.error(resolveError(error).message || '重置失败');
    }
  }
}
