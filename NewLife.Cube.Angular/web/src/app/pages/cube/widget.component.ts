import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import type { ApiResponse } from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { resolveError } from '../../utils/http';

/** 工作台部件 */
interface WidgetRow {
  name: string;
  title: string;
  icon: string;
  cols: number;
  category: string;
  permission: string;
  adminOnly: boolean;
  sort: number;
  enable: boolean;
}

const WIDGET_PATH = '/api/Cube/Widget';

/** 大小写不敏感取值（后端匿名对象大小写混用） */
function pick(row: Record<string, unknown> | null | undefined, key: string): unknown {
  if (!row) return undefined;
  const lower = key.toLowerCase();
  for (const name of Object.keys(row)) {
    if (name.toLowerCase() === lower) return row[name];
  }
  return undefined;
}

/**
 * 工作台部件管理（H-06）。
 *
 * 端点：GET /api/Cube/Widget 列表；POST Enable?name=&enable= 启停；
 * POST SaveGroupOrder?groups= 保存分组顺序；POST SaveGroupItemOrder?group=&names= 保存组内顺序。
 * 仅系统管理员可用（后端 CheckAdmin 拦截，普通账号显示错误态）。
 */
@Component({
  selector: 'app-widget-page',
  standalone: true,
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzCardModule, NzEmptyModule, NzIconModule, NzSpinModule, NzSwitchModule, NzTableModule, NzTagModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">工作台部件</h1>
          <p class="page-subtitle">部件启停、分组顺序与组内顺序（全局配置，仅系统管理员可修改）。</p>
        </div>
        <div class="page-actions">
          <button nz-button type="button" (click)="load()" [nzLoading]="loading"><span nz-icon nzType="reload"></span>刷新</button>
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon class="section-gap">
          <button nz-button nzSize="small" type="button" (click)="load()">重试</button>
        </nz-alert>
      }

      <nz-spin [nzSpinning]="loading">
        @if (!errorMessage) {
          <nz-card nzSize="small" class="section-gap">
            <div class="card-head">
              <div>
                <div class="card-title">分组顺序</div>
                <div class="muted caption">未列出的分组自动排到末尾；保存后作用于全体用户。</div>
              </div>
              <button nz-button nzType="primary" nzSize="small" [nzLoading]="savingGroups" [disabled]="!groups.length" (click)="saveGroupOrder()">
                保存顺序
              </button>
            </div>
            @if (groups.length) {
              <div class="group-order">
                @for (group of groups; track group; let i = $index) {
                  <span class="group-chip">
                    <span class="group-name">{{ group }}</span>
                    <button nz-button nzType="text" nzSize="small" [disabled]="i === 0" (click)="moveGroup(i, -1)" aria-label="上移分组">
                      <span nz-icon nzType="arrow-up"></span>
                    </button>
                    <button nz-button nzType="text" nzSize="small" [disabled]="i === groups.length - 1" (click)="moveGroup(i, 1)" aria-label="下移分组">
                      <span nz-icon nzType="arrow-down"></span>
                    </button>
                  </span>
                }
              </div>
            } @else {
              <p class="muted">暂无分组</p>
            }
          </nz-card>

          @if (!groups.length && !loading) {
            <nz-card nzSize="small"><nz-empty nzNotFoundContent="暂无已注册部件"></nz-empty></nz-card>
          }

          @for (group of groups; track group) {
            <nz-card nzSize="small" class="section-gap">
              <div class="card-head">
                <div>
                  <div class="card-title">{{ group }}</div>
                  <div class="muted caption">{{ widgetsIn(group).length }} 个部件</div>
                </div>
                <button nz-button nzSize="small" [nzLoading]="savingGroup === group" (click)="saveGroupItems(group)">保存组内顺序</button>
              </div>
              <nz-table [nzData]="widgetsIn(group)" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead>
                  <tr>
                    <th>部件</th>
                    <th nzWidth="180px">名称</th>
                    <th nzWidth="80px">宽度</th>
                    <th nzWidth="160px">可见性</th>
                    <th nzWidth="80px">启用</th>
                    <th nzWidth="120px">排序</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of widgetsIn(group); track row.name; let i = $index) {
                    <tr>
                      <td>{{ row.title || row.name }}</td>
                      <td class="mono muted">{{ row.name }}</td>
                      <td>{{ row.cols || '—' }}</td>
                      <td>
                        @if (row.adminOnly) {
                          <nz-tag>仅管理员</nz-tag>
                        } @else if (row.permission) {
                          <nz-tag nzColor="blue">{{ row.permission }}</nz-tag>
                        } @else {
                          <nz-tag nzColor="green">所有用户</nz-tag>
                        }
                      </td>
                      <td>
                        <nz-switch [ngModel]="row.enable" nzSize="small" (ngModelChange)="toggle(row, $event)"></nz-switch>
                      </td>
                      <td>
                        <button nz-button nzType="text" nzSize="small" [disabled]="i === 0" (click)="moveItem(group, i, -1)" aria-label="上移部件">
                          <span nz-icon nzType="arrow-up"></span>
                        </button>
                        <button
                          nz-button
                          nzType="text"
                          nzSize="small"
                          [disabled]="i === widgetsIn(group).length - 1"
                          (click)="moveItem(group, i, 1)"
                          aria-label="下移部件"
                        >
                          <span nz-icon nzType="arrow-down"></span>
                        </button>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-card>
          }
        }
      </nz-spin>
    </div>
  `,
  styles: [
    `
      .card-head {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--sp-3);
        margin-bottom: var(--sp-2);
      }
      .card-title {
        font-weight: 600;
        color: var(--text-1);
      }
      .caption {
        font-size: 12px;
      }
      .group-order {
        display: flex;
        flex-wrap: wrap;
        gap: var(--sp-2);
      }
      .group-chip {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 2px 4px 2px 10px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: var(--bg-fill-2);
      }
      .group-name {
        font-weight: 500;
      }
    `,
  ],
})
export class WidgetComponent implements OnInit {
  widgets: WidgetRow[] = [];
  groups: string[] = [];
  /** 组内顺序（只保存名称顺序，细节取自 widgets） */
  items: Record<string, string[]> = {};
  loading = false;
  errorMessage = '';
  savingGroups = false;
  savingGroup = '';
  acting = '';

  constructor(
    private api: ApiService,
    private message: NzMessageService,
  ) {}

  ngOnInit() {
    void this.load();
  }

  private get client() {
    return this.api.api.client;
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const res = await this.client.get<ApiResponse<Record<string, unknown>>>(WIDGET_PATH);
      const data = res.data?.data;
      const list = Array.isArray(data?.['widgets']) ? (data!['widgets'] as Record<string, unknown>[]) : [];
      this.widgets = list.map((item) => ({
        name: String(pick(item, 'name') ?? ''),
        title: String(pick(item, 'title') ?? ''),
        icon: String(pick(item, 'icon') ?? ''),
        cols: Number(pick(item, 'cols') ?? 0) || 0,
        category: String(pick(item, 'category') ?? ''),
        permission: String(pick(item, 'permission') ?? ''),
        adminOnly: pick(item, 'adminOnly') === true,
        sort: Number(pick(item, 'sort') ?? 0) || 0,
        enable: pick(item, 'enable') !== false,
      }));

      const categories = [...new Set(this.widgets.map((item) => item.category).filter(Boolean))];
      const configuredRaw = pick(data, 'groupOrder');
      const configured = Array.isArray(configuredRaw) ? configuredRaw.map(String) : [];
      this.groups = [
        ...configured.filter((group) => categories.includes(group)),
        ...categories.filter((group) => !configured.includes(group)),
      ];

      const orderRaw = pick(data, 'groupItems');
      const order = orderRaw && typeof orderRaw === 'object' && !Array.isArray(orderRaw) ? (orderRaw as Record<string, unknown>) : {};
      this.items = {};
      for (const group of this.groups) {
        const names = this.widgets.filter((item) => item.category === group).sort((a, b) => a.sort - b.sort).map((item) => item.name);
        const savedRaw = pick(order, group);
        const saved = Array.isArray(savedRaw) ? savedRaw.map(String) : [];
        this.items[group] = [...saved.filter((name) => names.includes(name)), ...names.filter((name) => !saved.includes(name))];
      }
    } catch (error) {
      this.errorMessage = resolveError(error).message || '部件列表加载失败（该页仅系统管理员可用）';
      this.widgets = [];
      this.groups = [];
      this.items = {};
    } finally {
      this.loading = false;
    }
  }

  /** 指定分组内的部件（按已保存顺序） */
  widgetsIn(group: string): WidgetRow[] {
    const order = this.items[group] ?? [];
    const list = this.widgets.filter((item) => item.category === group);
    return order.map((name) => list.find((item) => item.name === name)).filter((item): item is WidgetRow => !!item);
  }

  moveGroup(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= this.groups.length) return;
    const next = [...this.groups];
    [next[index], next[target]] = [next[target], next[index]];
    this.groups = next;
  }

  moveItem(group: string, index: number, delta: number) {
    const names = [...(this.items[group] ?? [])];
    const target = index + delta;
    if (target < 0 || target >= names.length) return;
    [names[index], names[target]] = [names[target], names[index]];
    this.items = { ...this.items, [group]: names };
  }

  async saveGroupOrder() {
    if (this.savingGroups) return;
    this.savingGroups = true;
    try {
      const res = await this.client.post('/api/Cube/Widget/SaveGroupOrder', null, { params: { groups: this.groups.join(',') } });
      const body = res.data as { message?: string } | undefined;
      this.message.success(body?.message || '分组顺序已保存');
    } catch (error) {
      this.message.error(resolveError(error).message || '保存失败');
    } finally {
      this.savingGroups = false;
    }
  }

  async saveGroupItems(group: string) {
    if (this.savingGroup) return;
    this.savingGroup = group;
    try {
      const names = (this.items[group] ?? []).join(',');
      const res = await this.client.post('/api/Cube/Widget/SaveGroupItemOrder', null, { params: { group, names } });
      const body = res.data as { message?: string } | undefined;
      this.message.success(body?.message || '组内顺序已保存');
    } catch (error) {
      this.message.error(resolveError(error).message || '保存失败');
    } finally {
      this.savingGroup = '';
    }
  }

  async toggle(row: WidgetRow, enable: boolean) {
    if (this.acting) return;
    const previous = row.enable;
    row.enable = enable;
    this.acting = row.name;
    try {
      await this.client.post('/api/Cube/Widget/Enable', null, { params: { name: row.name, enable } });
      this.message.success(enable ? `${row.title || row.name} 已启用` : `${row.title || row.name} 已禁用`);
    } catch (error) {
      row.enable = previous;
      this.message.error(resolveError(error).message || '操作失败');
    } finally {
      this.acting = '';
    }
  }
}
