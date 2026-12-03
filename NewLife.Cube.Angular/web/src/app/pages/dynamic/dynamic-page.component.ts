import {
  AfterViewChecked,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  QueryList,
  ViewChildren,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpaceModule } from 'ng-zorro-antd/space';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDropDownModule } from 'ng-zorro-antd/dropdown';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzToolTipModule } from 'ng-zorro-antd/tooltip';
import { NzGridModule } from 'ng-zorro-antd/grid';
import {
  Auth,
  EXPORT_FORMATS,
  getFieldValue,
  resolveColumnAlign,
  resolveColumnWidth,
  resolveModelKey,
  resolveUrl,
  toggleListView,
  validateRequiredFields,
  normalizeChartList,
  type DataField,
  type EntityMeta,
  type PageSetting,
} from '@newlifex/cube';
import * as echarts from 'echarts';
import { ApiService } from '../../services/api.service';
import { UserService } from '../../services/user.service';
import { PrefsService } from '../../services/prefs.service';
import { AiService } from '../../services/ai.service';
import { FieldInputComponent } from '../../components/field-input.component';
import { ColumnSettingComponent } from '../../components/column-setting.component';
import { applyColumnPrefs, defaultColumnPrefs, type ColumnPrefs } from '../../utils/columns';
import { buildTreeRows, detectTreeField } from '../../utils/tree';
import { buildSearchParams, isKeywordField, isRangeField } from '../../utils/search';
import { formatFieldValue, rowKeyOf } from '../../utils/format';
import { mergeAiFillValues } from '../../utils/ai';

/** 开发模式操作 */
const DEVELOP_ACTIONS = [
  { act: 'Backup', label: '备份数据', danger: false },
  { act: 'BackupAndExport', label: '备份并导出', danger: false },
  { act: 'Restore', label: '还原备份', danger: false },
  { act: 'Clear', label: '清空数据表', danger: true },
];

@Component({
  selector: 'app-dynamic-page',
  standalone: true,
  imports: [
    CommonModule, FormsModule, NzAlertModule,
    NzTableModule, NzButtonModule, NzCardModule, NzFormModule,
    NzModalModule, NzDescriptionsModule, NzPopconfirmModule,
    NzSpaceModule, NzIconModule, NzDividerModule,
    NzDropDownModule, NzEmptyModule, NzTagModule, NzToolTipModule, NzGridModule,
    FieldInputComponent, ColumnSettingComponent,
  ],
  template: `
    @if (viewMode === 'chart') {
      @if (chartList.length) {
        <nz-card style="margin-bottom: 16px;">
          @for (opt of chartList; track $index) {
            <div #chartContainer style="width: 100%; height: 400px;"></div>
          }
        </nz-card>
      } @else {
        <nz-empty nzNotFoundContent="暂无图表" style="margin-bottom: 16px"></nz-empty>
      }
    }

    @if (searchFields.length) {
      <nz-card style="margin-bottom: 16px;">
        <form nz-form nzLayout="inline" (ngSubmit)="handleSearch()">
          @for (field of searchFields; track field.name) {
            <nz-form-item>
              <nz-form-label>{{ field.displayName || field.name }}</nz-form-label>
              <nz-form-control>
                @if (isRange(field)) {
                  <div class="range-row">
                    <app-field-input [field]="rangeStartField(field)" [value]="searchForm[field.name]"
                      (valueChange)="searchForm[field.name] = $event"></app-field-input>
                    <span class="range-sep">~</span>
                    <app-field-input [field]="rangeEndField(field)" [value]="searchForm[rangeEndName(field)]"
                      (valueChange)="searchForm[rangeEndName(field)] = $event"></app-field-input>
                  </div>
                } @else {
                  <app-field-input [field]="field" [value]="searchForm[field.name]"
                    (valueChange)="searchForm[field.name] = $event"></app-field-input>
                }
              </nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-space>
              <button *nzSpaceItem nz-button nzType="primary" type="submit">
                <span nz-icon nzType="search"></span>搜索
              </button>
              <button *nzSpaceItem nz-button type="button" (click)="handleReset()">重置</button>
            </nz-space>
          </nz-form-item>
        </form>
      </nz-card>
    }

    @if (configMode) {
      <nz-card nzTitle="系统设置">
        <div nz-card-extra>
          <button nz-button nzType="primary" [nzLoading]="submitLoading" [disabled]="!canEdit" (click)="handleConfigSave()">保存</button>
        </div>
        @if (formError) {
          <nz-alert nzType="error" [nzMessage]="formError" nzShowIcon style="margin-bottom: 12px"></nz-alert>
        }
        <form nz-form nzLayout="vertical">
          <div nz-row [nzGutter]="16">
            @for (field of editFields; track field.name) {
              <div nz-col [nzXs]="24" [nzMd]="12">
                <nz-form-item>
                  <nz-form-label [nzRequired]="!!field.required">{{ field.displayName || field.name }}</nz-form-label>
                  <nz-form-control>
                    <app-field-input [field]="field" [value]="formData[formKeyOf(field, formData)]"
                      (valueChange)="onFormValueChange(field, $event)"></app-field-input>
                    @if (field.description) {
                      <div class="field-hint">{{ field.description }}</div>
                    }
                  </nz-form-control>
                </nz-form-item>
              </div>
            }
          </div>
        </form>
      </nz-card>
    } @else {
    <div class="toolbar">
      <nz-space>
        @if (canAdd) {
          <button *nzSpaceItem nz-button nzType="primary" (click)="handleAdd()">
            <span nz-icon nzType="plus"></span>新增
          </button>
        }
        @if (canDelete && selectable) {
          <button *nzSpaceItem nz-button nzDanger [disabled]="!checkedIds.size" (click)="handleBatchDelete()">
            <span nz-icon nzType="delete"></span>批量删除
          </button>
        }
        <button *nzSpaceItem nz-button (click)="loadData()">
          <span nz-icon nzType="reload"></span>刷新
        </button>
        <button *nzSpaceItem nz-button (click)="toggleView()">{{ viewMode === 'table' ? '图表' : '表格' }}</button>
        @if (allListFields.length) {
          <app-column-setting *nzSpaceItem [fields]="allListFields" [prefs]="columnPrefs"
            (prefsChange)="onColumnPrefsChange($event)"></app-column-setting>
        }
        @if (canDevelop) {
          <button *nzSpaceItem nz-button nz-dropdown [nzDropdownMenu]="developMenu">
            <span nz-icon nzType="thunderbolt"></span>高级 <span nz-icon nzType="down"></span>
          </button>
          <nz-dropdown-menu #developMenu="nzDropdownMenu">
            <ul nz-menu>
              @for (item of developActions; track item.act) {
                <li nz-menu-item [class.danger-item]="item.danger" (click)="handleDevelop(item.act, item.label)">{{ item.label }}</li>
              }
            </ul>
          </nz-dropdown-menu>
        }
      </nz-space>

      <nz-space>
        @if (showToolbar && canExport) {
          <button *nzSpaceItem nz-button nz-dropdown [nzDropdownMenu]="exportMenu">
            <span nz-icon nzType="download"></span>导出 <span nz-icon nzType="down"></span>
          </button>
          <nz-dropdown-menu #exportMenu="nzDropdownMenu">
            <ul nz-menu>
              @for (opt of exportOptions; track opt.key) {
                <li nz-menu-item (click)="handleExport(opt.key)">{{ opt.label }}</li>
              }
            </ul>
          </nz-dropdown-menu>
        }
        @if (showToolbar && canImport) {
          <button *nzSpaceItem nz-button type="button" [nzLoading]="importing" (click)="importInput.click()">
            <span nz-icon nzType="upload"></span>导入
          </button>
          <input #importInput type="file" class="hidden-input" accept=".xlsx,.xls,.csv,.json,.xml" (change)="onImportFile($event)" />
        }
      </nz-space>
    </div>

    <nz-table
      #basicTable
      [style.display]="viewMode === 'table' ? null : 'none'"
      [nzData]="displayData"
      [nzLoading]="loading"
      [nzPageIndex]="pageIndex"
      [nzPageSize]="pageSize"
      [nzTotal]="total"
      [nzFrontPagination]="false"
      [nzScroll]="{ x: tableScrollX }"
      [nzShowSizeChanger]="!treeField"
      [nzShowPagination]="!treeField"
      (nzPageIndexChange)="onPageChange($event)"
      (nzPageSizeChange)="onPageSizeChange($event)"
    >
      <thead>
        <tr>
          @if (selectable) {
            <th nzShowCheckbox [(nzChecked)]="allChecked" (nzCheckedChange)="onAllChecked($event)"></th>
          }
          @for (field of displayFields; track field.name) {
            <th [nzWidth]="columnWidthPx(field)" [style.text-align]="columnAlign(field)" [title]="field.headerTitle || field.description || null">
              {{ field.header || field.displayName || field.name }}
            </th>
          }
          <th nzWidth="180px">操作</th>
        </tr>
      </thead>
      <tbody>
        @for (row of basicTable.data; track rowId(row)) {
          <tr (dblclick)="onRowDblclick(row)">
            @if (selectable) {
              <td nzShowCheckbox [nzChecked]="checkedIds.has(rowId(row))" (nzCheckedChange)="onItemChecked(rowId(row), $event)"></td>
            }
            @for (field of displayFields; track field.name; let first = $first) {
              <td [style.text-align]="columnAlign(field)">
                @if (first && treeField) {
                  <span [style.padding-left.px]="(row['__depth'] || 0) * 16">
                    @if (row['__hasChildren']) {
                      <button nz-button nzType="text" nzSize="small" class="tree-toggle" (click)="toggleExpand(row, $event)">
                        {{ expandedKeys.has(rowId(row)) ? '▾' : '▸' }}
                      </button>
                    }
                    @if (field.url) {
                      <a [href]="fieldUrl(field, row)" [target]="field.target === '_blank' ? '_blank' : null" rel="noopener noreferrer"
                        (click)="onFieldLink(field, row, $event)">{{ fieldText(field, row) || '查看' }}</a>
                    } @else {
                      {{ fieldText(field, row) }}
                    }
                  </span>
                } @else if (field.url) {
                  <a [href]="fieldUrl(field, row)" [target]="field.target === '_blank' ? '_blank' : null" rel="noopener noreferrer"
                    (click)="onFieldLink(field, row, $event)">{{ fieldText(field, row) || '查看' }}</a>
                } @else {
                  {{ fieldText(field, row) }}
                }
              </td>
            }
            <td>
              <button nz-button nzType="link" nzSize="small" (click)="handleDetail(row)">详情</button>
              @if (canEdit) {
                <button nz-button nzType="link" nzSize="small" (click)="handleEdit(row)">编辑</button>
              }
              @if (canDelete) {
                @if (isDeleted(row)) {
                  <button nz-button nzType="link" nzSize="small" nz-popconfirm nzPopconfirmTitle="确认恢复该记录？" (nzOnConfirm)="handleRestore(row)">恢复</button>
                } @else {
                  <button nz-button nzType="link" nzDanger nzSize="small" nz-popconfirm nzPopconfirmTitle="确认删除？" (nzOnConfirm)="handleDelete(row)">删除</button>
                }
              }
            </td>
          </tr>
        }
        @if (showFooter && statData) {
          <tr class="stat-row">
            @if (selectable) {
              <td></td>
            }
            @for (field of displayFields; track field.name; let idx = $index) {
              <td>{{ idx === 0 ? '合计' : fieldText(field, statData) }}</td>
            }
            <td></td>
          </tr>
        }
      </tbody>
    </nz-table>
    }

    <nz-modal [(nzVisible)]="formVisible" [nzTitle]="isEdit ? '编辑' : '新增'"     [nzWidth]="680"
      [nzBodyStyle]="{ 'max-height': '65vh', 'overflow-y': 'auto' }"
      (nzOnCancel)="closeForm()" (nzOnOk)="handleFormSubmit()" [nzOkLoading]="submitLoading">
      <ng-container *nzModalContent>
        @if (formError) {
          <nz-alert nzType="error" [nzMessage]="formError" nzShowIcon style="margin-bottom: 12px" />
        }
        <form nz-form nzLayout="vertical">
          @for (field of formFields; track field.name) {
            <nz-form-item>
              <nz-form-label [nzRequired]="!!field.required">{{ field.displayName || field.name }}</nz-form-label>
              <nz-form-control>
                <app-field-input [field]="field" [value]="formData[formKeyOf(field, formData)]"
                  (valueChange)="onFormValueChange(field, $event)"></app-field-input>
              </nz-form-control>
            </nz-form-item>
          }
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal [(nzVisible)]="detailVisible" nzTitle="详情" [nzWidth]="680" [nzFooter]="null" (nzOnCancel)="closeDetail()">
      <ng-container *nzModalContent>
        <nz-descriptions nzBordered [nzColumn]="1">
          @for (field of detailFields; track field.name) {
            <nz-descriptions-item [nzTitle]="field.displayName || field.name">
              {{ fieldText(field, detailData) || '-' }}
            </nz-descriptions-item>
          }
        </nz-descriptions>
      </ng-container>
    </nz-modal>
  `,
  styles: [
    `
      .toolbar {
        display: flex;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 8px;
        margin-bottom: 12px;
      }
      .range-row {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .range-sep {
        color: var(--cube-text-secondary);
      }
      .hidden-input {
        display: none;
      }
      .stat-row {
        background: rgba(127, 127, 127, 0.08);
        font-weight: 600;
      }
      .danger-item {
        color: #ff4d4f;
      }
      .tree-toggle {
        min-width: 20px;
        padding: 0 4px;
      }
      .field-hint {
        margin-top: 4px;
        font-size: 12px;
        color: var(--cube-text-secondary);
      }
    `,
  ],
})
export class DynamicPageComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChildren('chartContainer') chartContainers!: QueryList<ElementRef<HTMLDivElement>>;

  typePath = '';
  setting: PageSetting = {};
  entity: EntityMeta = {};

  configMode = false;
  allListFields: DataField[] = [];
  displayFields: DataField[] = [];
  searchFields: DataField[] = [];
  addFields: DataField[] = [];
  editFields: DataField[] = [];
  detailFields: DataField[] = [];
  columnPrefs: ColumnPrefs = { hidden: [], order: [] };

  tableData: Record<string, any>[] = [];
  displayData: Record<string, any>[] = [];
  expandedKeys = new Set<any>();
  treeField: string | undefined;
  softDeleteField: string | undefined;
  loading = false;
  importing = false;
  pageIndex = 1;
  pageSize = 20;
  total = 0;
  statData: Record<string, any> | null = null;

  searchForm: Record<string, any> = {};
  checkedIds = new Set<any>();
  allChecked = false;

  formVisible = false;
  isEdit = false;
  formData: Record<string, any> = {};
  submitLoading = false;
  formError = '';

  detailVisible = false;
  detailData: Record<string, any> = {};

  // 权限与页面开关
  canAdd = false;
  canEdit = false;
  canDelete = false;
  canExport = false;
  canImport = false;
  canDevelop = false;

  get selectable(): boolean {
    return this.setting.enableSelect !== false && !this.setting.isReadOnly;
  }

  get showToolbar(): boolean {
    return this.setting.enableToolbar !== false;
  }

  get showFooter(): boolean {
    return this.setting.enableFooter !== false;
  }

  exportOptions = EXPORT_FORMATS;
  developActions = DEVELOP_ACTIONS;

  chartList: any[] = [];
  viewMode: 'table' | 'chart' = 'table';
  private chartInstances: any[] = [];
  private chartsInitialized = false;
  private resizeHandler = () => {
    for (const instance of this.chartInstances) instance?.resize();
  };

  get formFields(): DataField[] {
    return this.isEdit ? this.editFields : this.addFields;
  }

  get tableScrollX(): string {
    const width = this.displayFields.reduce((sum, field) => sum + (resolveColumnWidth(field) ?? 140), 0);
    return `${width + (this.selectable ? 60 : 0) + 200}px`;
  }

  private routeSub?: Subscription;
  private unregisterFill?: () => void;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService,
    private userService: UserService,
    private prefs: PrefsService,
    private ai: AiService,
    private message: NzMessageService,
  ) {}

  ngOnInit() {
    this.routeSub = this.route.url.subscribe((segments) => {
      this.typePath = '/' + segments.map((s) => s.path).join('/');
      this.pageIndex = 1;
      this.checkedIds.clear();
      this.updatePermissions();
      this.loadFields()
        .then(() => this.loadData())
        .catch((error) => void this.handleLoadError(error));
      void this.loadChartData();
    });
    window.addEventListener('resize', this.resizeHandler);

    this.unregisterFill = this.ai.registerFillTarget((values) => {
      if (this.detailVisible) return false;
      if (!this.formVisible) this.handleAdd();
      const count = mergeAiFillValues(this.formData, values);
      if (count) {
        this.formData = { ...this.formData };
        this.syncAiContext();
      }
      return count > 0;
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    window.removeEventListener('resize', this.resizeHandler);
    this.unregisterFill?.();
    this.disposeCharts();
    this.ai.resetPageContext();
  }

  ngAfterViewChecked() {
    if (this.viewMode === 'chart' && this.chartList.length && this.chartContainers?.length && !this.chartsInitialized) {
      this.initCharts();
      this.chartsInitialized = true;
    }
  }

  /** 页面元数据加载失败：区分无权限与不存在，跳转错误页而不是白屏 */
  private async handleLoadError(error: unknown) {
    const status = Number(
      (error as { status?: number; response?: { status?: number } })?.status
      ?? (error as { response?: { status?: number } })?.response?.status
      ?? 0,
    );
    const target = status === 403 || status === 401 ? status : 404;
    await this.router.navigate(['/error', target]);
  }

  // ── 权限 ──
  private updatePermissions() {
    const perms = this.userService.getMenuPermission(this.typePath);
    const readOnly = this.setting.isReadOnly === true;
    this.canAdd = !readOnly && String(Auth.ADD) in perms && this.setting.enableAdd !== false;
    this.canEdit = !readOnly && String(Auth.EDIT) in perms;
    this.canDelete = !readOnly && String(Auth.DELETE) in perms;
    this.canExport = String(Auth.EXPORT) in perms;
    this.canImport = String(Auth.IMPORT) in perms;
    // 开发操作仅系统管理员在开发模式下可用
    this.canDevelop = this.setting.develop === true && this.setting.isSystem === true && !readOnly;
  }

  // ── 元数据与列设置 ──
  async loadFields() {
    // 权限位来自菜单树；页面可能在菜单加载完成前初始化，这里补齐一次
    if (!this.userService.menus().length) {
      await this.userService.fetchMenus().catch(() => undefined);
    }
    const res = await this.api.page.getPage(this.typePath);
    const meta = res.data;
    this.setting = (meta?.setting ?? {}) as PageSetting;
    this.entity = meta?.entity ?? {};
    this.allListFields = meta?.list ?? [];
    this.searchFields = meta?.search ?? [];
    this.addFields = meta?.addForm ?? [];
    this.editFields = meta?.editForm ?? [];
    this.detailFields = meta?.detail ?? [];
    // 单对象配置页（ConfigController）：无列表字段，只有编辑表单
    this.configMode = !this.allListFields.length && this.editFields.length > 0;
    this.updatePermissions();

    this.columnPrefs = await this.prefs.loadColumns(this.typePath);
    if (!this.columnPrefs.order.length && !this.columnPrefs.hidden.length) {
      this.columnPrefs = defaultColumnPrefs(this.allListFields);
    }
    this.applyColumns();

    const pk = this.entity.primaryKey || 'Id';
    this.treeField = this.setting && (this.setting as { tree?: boolean }).tree
      ? detectTreeField(this.allListFields, pk)
      : undefined;
    // 树形表格需要一次加载全部层级，翻页由展开代替
    if (this.treeField) this.pageSize = 10000;
    this.softDeleteField = this.allListFields.find((field) =>
      ['deleted', 'isdeleted'].includes((field.name ?? '').toLowerCase()),
    )?.name;
  }

  private applyColumns() {
    this.displayFields = applyColumnPrefs(this.allListFields, this.columnPrefs).filter((field) => field.visible !== false);
  }

  async onColumnPrefsChange(prefs: ColumnPrefs) {
    this.columnPrefs = prefs;
    this.applyColumns();
    await this.prefs.saveColumns(this.typePath, prefs);
  }

  // ── 数据 ──
  async loadData() {
    if (!this.typePath) return;
    if (this.configMode) {
      await this.loadConfig();
      return;
    }
    this.loading = true;
    try {
      const params = buildSearchParams(this.searchFields, this.searchForm);
      const res = await this.api.page.getList(this.typePath, {
        pageIndex: this.pageIndex - 1,
        pageSize: this.pageSize,
        ...params,
      });
      this.tableData = res.data || [];
      this.statData = (res as any).stat ?? null;
      if (res.page) this.total = res.page.totalCount || 0;
      this.buildDisplayData();
      this.checkedIds.clear();
      this.allChecked = false;
      this.syncAiContext();
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '数据加载失败');
    } finally {
      this.loading = false;
    }
  }

  private buildDisplayData() {
    const pk = this.entity.primaryKey || 'Id';
    if (!this.treeField) {
      this.displayData = this.tableData;
      return;
    }

    const roots = buildTreeRows(this.tableData, pk, this.treeField);
    const rows: Record<string, any>[] = [];
    const allKeys = new Set<any>();

    const walk = (nodes: Record<string, any>[], depth: number) => {
      for (const node of nodes) {
        const children = (node['children'] as Record<string, any>[] | undefined) ?? [];
        const key = this.rowId(node);
        const decorated = { ...node, __depth: depth, __hasChildren: children.length > 0 };
        rows.push(decorated);
        if (children.length) {
          allKeys.add(key);
          if (this.expandedKeys.has(key)) walk(children, depth + 1);
        }
      }
    };

    // 首次加载默认展开全部父节点
    if (!this.expandedKeys.size) {
      const collect = (nodes: Record<string, any>[]) => {
        for (const node of nodes) {
          const children = (node['children'] as Record<string, any>[] | undefined) ?? [];
          if (children.length) {
            this.expandedKeys.add(this.rowId(node));
            collect(children);
          }
        }
      };
      collect(roots);
    }

    walk(roots, 0);
    this.displayData = rows;
    this.treeKeys = allKeys;
  }

  treeKeys = new Set<any>();

  toggleExpand(row: Record<string, any>, event: Event) {
    event.stopPropagation();
    const key = this.rowId(row);
    if (this.expandedKeys.has(key)) this.expandedKeys.delete(key);
    else this.expandedKeys.add(key);
    this.expandedKeys = new Set(this.expandedKeys);
    this.buildDisplayData();
  }

  /** 配置页：读取单对象配置 */
  private async loadConfig() {
    this.loading = true;
    try {
      const res = await this.api.api.client.get(this.typePath);
      const body = res.data as { code?: number; data?: Record<string, unknown> } | Record<string, unknown>;
      const data = (body as { data?: Record<string, unknown> })?.data ?? body;
      this.formData = (data ?? {}) as Record<string, any>;
      this.syncAiContext();
    } catch (error) {
      this.formError = error instanceof Error ? error.message : '配置加载失败';
    } finally {
      this.loading = false;
    }
  }

  /** 配置页：保存单对象配置 */
  async handleConfigSave() {
    const invalid = validateRequiredFields(this.editFields, this.formData);
    if (invalid.length) {
      this.formError = invalid.map((item) => item.message).join('；');
      return;
    }
    this.formError = '';
    this.submitLoading = true;
    try {
      const res = await this.api.api.client.put(this.typePath, this.formData);
      const body = res.data as { code?: number; message?: string };
      if (body?.code && body.code !== 0) {
        this.formError = body.message || '保存失败';
        return;
      }
      this.message.success('保存成功');
      await this.loadConfig();
    } catch (error) {
      this.formError = error instanceof Error ? error.message : '保存失败';
    } finally {
      this.submitLoading = false;
    }
  }

  onPageChange(page: number) {
    this.pageIndex = page;
    void this.loadData();
  }

  onPageSizeChange(size: number) {
    this.pageSize = size;
    this.pageIndex = 1;
    void this.loadData();
  }

  handleSearch() {
    this.pageIndex = 1;
    void this.loadData();
  }

  handleReset() {
    this.searchForm = {};
    this.pageIndex = 1;
    void this.loadData();
  }

  // ── 选择 ──
  onAllChecked(checked: boolean) {
    if (checked) {
      for (const row of this.tableData) this.checkedIds.add(this.rowId(row));
    } else {
      this.checkedIds.clear();
    }
    this.checkedIds = new Set(this.checkedIds);
  }

  onItemChecked(id: any, checked: boolean) {
    if (checked) this.checkedIds.add(id);
    else this.checkedIds.delete(id);
    this.checkedIds = new Set(this.checkedIds);
    this.allChecked = this.tableData.length > 0 && this.tableData.every((row) => this.checkedIds.has(this.rowId(row)));
  }

  // ── 单元格 ──
  rowId(row: Record<string, any>): any {
    return rowKeyOf(row, this.entity.primaryKey || 'Id');
  }

  rowKeyOf = rowKeyOf;

  cellValue(row: Record<string, any>, field: DataField): any {
    return getFieldValue(row, field.name);
  }

  fieldText(field: DataField, row: Record<string, any>): string {
    const value = this.cellValue(row, field);
    if (field.text) return this.replacePlaceholders(field.text, row);
    if (field.valueField) {
      const alt = getFieldValue(row, field.valueField);
      if (alt !== undefined && alt !== null && alt !== '') return formatFieldValue(field, alt);
    }
    return formatFieldValue(field, value);
  }

  fieldUrl(field: DataField, row: Record<string, any>): string {
    return field.url ? resolveUrl(field.url, row) : '#';
  }

  onFieldLink(field: DataField, row: Record<string, any>, event: MouseEvent) {
    if (!field.dataAction || field.dataAction !== 'action' || !field.url) return;
    event.preventDefault();
    const url = resolveUrl(field.url, row);
    this.api.api.client.get(url).then(() => {
      this.message.success('操作成功');
      void this.loadData();
    }).catch((error) => this.message.error(error instanceof Error ? error.message : '操作失败'));
  }

  private replacePlaceholders(text: string, row: Record<string, any>): string {
    return text.replace(/\{([^}]+)\}/g, (match, name: string) => {
      const key = Object.keys(row).find((k) => k.toLowerCase() === name.toLowerCase());
      return key ? String(row[key] ?? '') : match;
    });
  }

  columnWidthPx(field: DataField): string | null {
    const width = resolveColumnWidth(field);
    return width ? `${width}px` : null;
  }

  columnAlign(field: DataField): 'left' | 'center' | 'right' {
    return resolveColumnAlign(field);
  }

  formKeyOf(field: DataField, model: Record<string, any>): string {
    return resolveModelKey(field, model);
  }

  onFormValueChange(field: DataField, value: any) {
    this.formData[this.formKeyOf(field, this.formData)] = value;
  }

  // ── 搜索字段 ──
  isKeyword(field: DataField): boolean {
    return isKeywordField(field);
  }

  isRange(field: DataField): boolean {
    return isRangeField(field);
  }

  rangeStartField(field: DataField): DataField {
    return { ...field, kind: undefined, typeName: field.typeName, itemType: field.itemType };
  }

  rangeEndName(field: DataField): string {
    return field.end ?? field.name;
  }

  rangeEndField(field: DataField): DataField {
    return {
      ...field,
      name: this.rangeEndName(field),
      kind: undefined,
      displayName: `${field.displayName || field.name}（止）`,
      itemType: field.itemType,
      typeName: field.typeName,
    };
  }

  // ── 新增/编辑/详情 ──
  handleAdd() {
    this.isEdit = false;
    this.formData = {};
    this.formError = '';
    this.formVisible = true;
    this.syncAiContext();
  }

  handleEdit(row: Record<string, any>) {
    this.isEdit = true;
    this.formData = { ...row };
    this.formError = '';
    this.formVisible = true;
    this.syncAiContext();
  }

  closeForm() {
    this.formVisible = false;
    this.syncAiContext();
  }

  handleDetail(row: Record<string, any>) {
    this.detailData = { ...row };
    this.detailVisible = true;
    this.syncAiContext();
  }

  closeDetail() {
    this.detailVisible = false;
    this.syncAiContext();
  }

  onRowDblclick(row: Record<string, any>) {
    if (this.setting.enableTableDoubleClick === false) return;
    if (this.canEdit) this.handleEdit(row);
    else this.handleDetail(row);
  }

  async handleFormSubmit() {
    const invalid = validateRequiredFields(this.formFields, this.formData);
    if (invalid.length) {
      this.formError = invalid.map((item) => item.message).join('；');
      return;
    }
    this.formError = '';
    this.submitLoading = true;
    try {
      if (this.isEdit) await this.api.page.update(this.typePath, this.formData);
      else await this.api.page.add(this.typePath, this.formData);
      this.message.success(this.isEdit ? '编辑成功' : '新增成功');
      this.formVisible = false;
      this.syncAiContext();
      await this.loadData();
    } catch (error) {
      this.formError = error instanceof Error ? error.message : '操作失败';
    } finally {
      this.submitLoading = false;
    }
  }

  async handleDelete(row: Record<string, any>) {
    try {
      await this.api.page.remove(this.typePath, this.rowId(row));
      this.message.success('删除成功');
      await this.loadData();
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '删除失败');
    }
  }

  async handleRestore(row: Record<string, any>) {
    try {
      await this.api.page.restore(this.typePath, this.rowId(row));
      this.message.success('恢复成功');
      await this.loadData();
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '恢复失败');
    }
  }

  async handleBatchDelete() {
    if (!this.checkedIds.size) return;
    try {
      await this.api.page.deleteSelect(this.typePath, Array.from(this.checkedIds));
      this.message.success('批量删除成功');
      await this.loadData();
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '批量删除失败');
    }
  }

  isDeleted(row: Record<string, any>): boolean {
    if (!this.softDeleteField) return false;
    const value = getFieldValue(row, this.softDeleteField);
    return value === true || value === 1 || value === '1' || value === 'True' || value === 'true';
  }

  // ── 导入导出 ──
  handleExport(format: string) {
    window.open(this.api.page.getExportUrl(this.typePath, format), '_blank');
  }

  async onImportFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.importing = true;
    try {
      const res = await this.api.page.importFile(this.typePath, file);
      if (res.code === 0) {
        this.message.success('导入成功');
        await this.loadData();
      } else {
        this.message.error(res.message || '导入失败');
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '导入失败');
    } finally {
      this.importing = false;
    }
  }

  // ── 开发操作 ──
  handleDevelop(act: string, label: string) {
    const danger = act === 'Clear';
    const confirmed = window.confirm(danger
      ? '将清空当前实体全部数据，且不可恢复，确认继续？'
      : `确认执行「${label}」？`);
    if (!confirmed) return;
    this.api.api.client.get(`${this.typePath}/Develop`, { params: { act } }).then((res) => {
      this.message.success((res.data as any)?.message || '操作成功');
      if (act !== 'Backup') void this.loadData();
    }).catch((error) => this.message.error(error instanceof Error ? error.message : '操作失败'));
  }

  // ── 图表 ──
  toggleView() {
    this.viewMode = toggleListView(this.viewMode);
    if (this.viewMode === 'table') this.disposeCharts();
  }

  async loadChartData() {
    try {
      const res = await this.api.page.getChartData(this.typePath);
      this.chartList = normalizeChartList(res.data);
      this.chartsInitialized = false;
    } catch {
      this.chartList = [];
    }
  }

  private initCharts() {
    this.disposeCharts();
    this.chartContainers.forEach((ref, idx) => {
      const option = this.chartList[idx];
      if (!option) return;
      const instance = echarts.init(ref.nativeElement);
      instance.setOption(option);
      this.chartInstances.push(instance);
    });
  }

  private disposeCharts() {
    for (const instance of this.chartInstances) instance?.dispose();
    this.chartInstances = [];
    this.chartsInitialized = false;
  }

  // ── AI 页面上下文 ──
  private syncAiContext() {
    this.ai.setPageContext({
      page: this.configMode ? 'form' : this.detailVisible ? 'detail' : this.formVisible ? 'form' : 'list',
      mode: this.configMode ? 'edit' : this.isEdit ? 'edit' : 'add',
      id: this.formVisible || this.detailVisible ? this.rowId(this.formVisible ? this.formData : this.detailData) ?? 0 : 0,
      query: buildSearchParams(this.searchFields, this.searchForm),
    });
  }

  /** 供模板调试：当前是否关键字搜索 */
  get primaryKey(): string {
    return this.entity.primaryKey || 'Id';
  }
}
