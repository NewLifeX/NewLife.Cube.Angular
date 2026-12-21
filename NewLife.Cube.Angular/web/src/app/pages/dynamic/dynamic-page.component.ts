import {
  AfterViewChecked,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  QueryList,
  ViewChild,
  ViewChildren,
  ChangeDetectionStrategy,
  effect,
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NgClass } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpaceModule } from 'ng-zorro-antd/space';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { NzMessageService } from 'ng-zorro-antd/message';
import {
  Auth,
  EXPORT_FORMATS,
  applyFieldPreset,
  getFieldValue,
  getPagePreset,
  isBlankValue,
  resolveColumnAlign,
  resolveColumnWidth,
  resolveModelKey,
  resolveRequestUrl,
  toggleListView,
  validateRequiredFields,
  type DataField,
  type EntityMeta,
  type PageSetting,
  type PagePreset,
  type ToolbarItem,
} from '@newlifex/cube';
import * as echarts from 'echarts';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { UserService } from '../../services/user.service';
import { PrefsService } from '../../services/prefs.service';
import { AppService } from '../../services/app.service';
import { AiService } from '../../services/ai.service';
import { DirtyStateService } from '../../services/dirty-state.service';
import { FieldInputComponent } from '../../components/field-input.component';
import { MapSelectComponent } from '../../components/map-select.component';
import { UserSearchSelectComponent } from '../../components/user-search-select.component';
import { ColumnSettingComponent } from '../../components/column-setting.component';
import { TableCellComponent } from '../../components/table-cell.component';
import { CronJobComponent } from '../cube/cron-job.component';
import { WidgetComponent } from '../cube/widget.component';
import { applyColumnPrefs, defaultColumnPrefs, type ColumnPrefs } from '../../utils/columns';
import { buildTreeRows, detectTreeField } from '../../utils/tree';
import {
  buildSearchParams,
  conditionFieldsOf,
  findKeywordField,
  isKeywordField,
  isMultiSearchField,
  isRangeField,
  isUserField,
  mapProviderField,
  mapQueryParamsToSearchValues,
  normalizeSearchValue,
  resolveColumnWidthRange,
  resolveSearchControl,
  type SearchControl,
} from '../../utils/search';
import {
  asEchartsOption,
  containsMapChart,
  normalizeMapOption,
  toChartOptions,
  withChinaGeo,
  CHINA_MAP_NAME,
  type ChartOption,
} from '../../utils/chart-map';
import { logColumnRole, logConclusion, type LogColumnRole } from '../../utils/log-view';
import { canManageMembers, queryDefaults, tenantMembersLink } from '../../utils/tenant';
import { resolvePageMenu, type PageMenuInfo } from '../../utils/menu-search';
import { formatDateTime, formatFieldValue, rowKeyOf } from '../../utils/format';
import { mergeAiFillValues } from '../../utils/ai';
import { resolveError } from '../../utils/http';
import { withPagination } from '../../utils/pagination';
import { normalizeImportResult, toImportErrorCsv, type ImportResult } from '../../utils/import-result';
import { IMPORT_ACCEPT } from '../../utils/sanitize';
import { ENABLE_FIELD_NAME, boolOf, buildEnableBody, canToggleEnableField, cellClass, cellText, isEnableField, rowClassOf } from '../../utils/table';
import { renderMarkdown } from '../../utils/markdown';
import { sanitizeHtml } from '../../utils/sanitize';
import { formatJsonText, isValidJsonText } from '../../utils/json';
import { TranslatePipe } from '../../utils/translate.pipe';
import { readSharePayload, readShareQuery, readShareToken, type ListShareResult } from '../../utils/list-share';
import { buildPagePresetSnippet } from '../../utils/preset-snippet';
import { blobOf, saveBlob } from '../../utils/download';

/** 开发模式操作 */
const DEVELOP_ACTIONS = [
  { act: 'Backup', labelKey: 'list.actionBackup', danger: false },
  { act: 'BackupAndExport', labelKey: 'list.actionBackupExport', danger: false },
  { act: 'Restore', labelKey: 'list.actionRestore', danger: false },
  { act: 'Clear', labelKey: 'list.actionClear', danger: true },
];

interface FieldGroup {
  title: string;
  titleKey?: string;
  fields: DataField[];
}

/** CLR 数值类型名（小写） */
const NUMBER_TYPE_NAMES = new Set([
  'int16', 'int32', 'int64', 'uint16', 'uint32', 'uint64', 'byte', 'sbyte', 'single', 'double', 'decimal',
]);

/**
 * 表单控件产出的字符串还原为字段声明的类型。
 * 下拉/枚举选项的 value 是字符串，后端按 int 反序列化枚举与数值字段，直接提交会报“请求数据格式不正确”。
 * 带数据源的 String 字段（如 RoleIds="1,2"）保持文本。
 */
function coerceFieldValue(field: DataField, value: unknown): unknown {
  if (value === null || value === undefined || value === '') return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map((item) => coerceFieldValue(field, item));
  const typeName = (field.typeName ?? '').toLowerCase();
  if (NUMBER_TYPE_NAMES.has(typeName)) {
    const number = Number(value);
    return Number.isFinite(number) ? number : value;
  }
  if (field.dataSource && typeName !== 'string' && typeName !== 'boolean' && typeName !== 'guid') {
    const text = String(value);
    if (/^-?\d+$/.test(text)) return Number(text);
  }
  return value;
}

/** 特殊页识别：这些路径没有 /meta，由专页渲染（H-06） */
function detectSpecialPage(path: string): 'cronjob' | 'widget' | '' {
  const lower = (path || '').toLowerCase().replace(/\/+$/, '');
  if (lower.endsWith('/cube/cronjob')) return 'cronjob';
  if (lower.endsWith('/cube/widget')) return 'widget';
  return '';
}

/**
 * 动态实体页（列表 / 表单 / 详情 / 单对象配置）。
 *
 * 全部由 `/meta` 驱动：搜索区按 ItemType 渲染控件，表格按 ItemType 渲染单元格，
 * 表单按分类分组 + 三列/两列/单列响应式栅格，底部固定操作栏，支持 fieldErrors、必填、说明、未保存确认、附件上传。
 * 无 meta 或接口型控制器显示降级说明而不是白屏/404（H-07）。
 */
@Component({
  selector: 'app-dynamic-page',
  standalone: true,
  imports: [
    FormsModule,
    NgClass,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzDividerModule,
    NzDropdownModule,
    NzEmptyModule,
    NzFormModule,
    NzGridModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpaceModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
    FieldInputComponent,
    MapSelectComponent,
    UserSearchSelectComponent,
    ColumnSettingComponent,
    TableCellComponent,
    CronJobComponent,
    WidgetComponent,
    TranslatePipe,
  ],
  template: `
    @if (specialPage === 'cronjob') {
      <app-cron-job></app-cron-job>
    } @else if (specialPage === 'widget') {
      <app-widget-page></app-widget-page>
    } @else if (degrade) {
      <div class="degrade-card card-flat">
        <div class="degrade-icon"><span nz-icon nzType="file"></span></div>
        <h2 class="page-title">{{ 'list.noMeta' | t }}</h2>
        <p class="muted">{{ degrade.reason }}</p>
        <p><span class="muted">{{ 'list.noMetaPathColon' | t }}</span><span class="degrade-path">{{ degrade.path }}</span></p>
        <div class="degrade-actions">
          <button nz-button nzType="primary" (click)="reloadPage()">{{ 'common.retry' | t }}</button>
          <a nz-button routerLink="/home">{{ 'profile.backHome' | t }}</a>
          @if (canDevelop) {
            <a nz-button routerLink="/admin/tools">{{ 'tools.title' | t }}</a>
          }
        </div>
      </div>
    } @else {
      @if (loadError) {
        <nz-alert nzType="error" [nzMessage]="loadError" nzShowIcon class="section-gap">
          <button nz-button nzSize="small" type="button" (click)="loadData()">{{ 'common.retry' | t }}</button>
        </nz-alert>
      }
      @if (pageMenu; as menu) {
        <div class="list-page-header" data-testid="list-page-header">
          <div class="list-page-header__left">
            <h1 class="list-page-header__title" data-testid="list-page-title" [attr.title]="menu.title">{{ menu.title }}</h1>
          </div>
          @if (menu.remark) {
            <div class="list-page-header__right">
              <span class="list-page-header__remark" data-testid="list-page-remark" [attr.title]="menu.remark">{{ menu.remark }}</span>
            </div>
          }
        </div>
      } @else if (isTenantUserPage) {
        <!-- 租户关系页不走菜单入口，页头说明用途并提供回到租户列表的入口 -->
        <div class="list-page-header" data-testid="list-page-header">
          <div class="list-page-header__left">
            <h1 class="list-page-header__title">{{ 'tenantMember.relationTitle' | t }}</h1>
          </div>
          <div class="list-page-header__right">
            <a nz-button nzType="link" routerLink="/Admin/Tenant">{{ 'tenantMember.back' | t }}</a>
          </div>
        </div>
        <p class="muted section-gap">{{ 'tenantMember.relationHint' | t }}</p>
      }
      @if (viewMode === 'chart') {
        @if (chartList.length) {
          <nz-card style="margin-bottom: 16px;">
            @for (opt of chartList; track $index) {
              <div #chartContainer style="width: 100%; height: 400px;"></div>
            }
          </nz-card>
        } @else {
          <nz-empty [nzNotFoundContent]="'list.noChart' | t" style="margin-bottom: 16px"></nz-empty>
        }
      }

      @if (isShared) {
        <nz-alert nzType="info" [nzMessage]="'list.sharedReadOnly' | t" nzShowIcon style="margin-bottom: 16px" data-testid="share-readonly-banner"></nz-alert>
      }

      @if (searchFields.length && !configMode && !isShared) {
        <nz-card style="margin-bottom: 16px;">
          <form nz-form nzLayout="inline" (ngSubmit)="handleSearch()">
            @for (field of visibleSearchFields; track field.name) {
              <nz-form-item>
                <nz-form-label>{{ field.displayName || field.name }}</nz-form-label>
                <nz-form-control>
                  @switch (searchControlOf(field)) {
                    @case ('hidden') {
                      <!-- 无数据源、无映射的纯数值列：按约定不提供该搜索项 -->
                    }
                    @case ('range') {
                      <div class="range-row">
                        <app-field-input [field]="rangeStartField(field)" [value]="searchForm[field.name]" mode="search"
                          (valueChange)="searchForm[field.name] = $event"></app-field-input>
                        <span class="range-sep">~</span>
                        <app-field-input [field]="rangeEndField(field)" [value]="searchForm[rangeEndName(field)]" mode="search"
                          (valueChange)="searchForm[rangeEndName(field)] = $event"></app-field-input>
                      </div>
                    }
                    @case ('map') {
                      @if (mapProviderOf(field); as provider) {
                        <app-map-select [value]="searchForm[field.name]" [provider]="provider" [field]="field"
                          (valueChange)="onSearchValueChange(field, $event)"></app-map-select>
                      }
                    }
                    @case ('user') {
                      <app-user-search-select [value]="searchForm[field.name]"
                        (valueChange)="onSearchValueChange(field, $event)"></app-user-search-select>
                    }
                    @case ('select') {
                      <nz-select [ngModel]="searchForm[field.name]" (ngModelChange)="onSearchValueChange(field, $event)"
                        nzAllowClear nzShowSearch style="width: 100%"
                        [nzMode]="isMultiSelect(field) ? 'multiple' : 'default'"
                        [nzPlaceHolder]="('common.selectPrefix' | t) + (field.displayName || field.name)">
                        @for (option of dataSourceOptions(field); track option.value) {
                          <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
                        }
                      </nz-select>
                    }
                    @case ('lov') {
                      <app-field-input [field]="field" [value]="searchForm[field.name]" mode="search"
                        (valueChange)="onSearchValueChange(field, $event)"></app-field-input>
                    }
                    @default {
                      <app-field-input [field]="field" [value]="searchForm[field.name]" mode="search"
                        (valueChange)="onSearchValueChange(field, $event)"></app-field-input>
                    }
                  }
                </nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-space>
                @if (keywordSearchField; as keyword) {
                  <input *nzSpaceItem nz-input class="keyword-input"
                    [value]="searchForm[keyword.name] ?? ''"
                    [placeholder]="keywordPlaceholder"
                    (input)="onKeywordInput(keyword, $event)"
                    (keydown.enter)="onKeywordEnter($event)" />
                }
                <button *nzSpaceItem nz-button nzType="primary" type="submit">
                  <span nz-icon nzType="search"></span>{{ 'common.search' | t }}</button>
                <button *nzSpaceItem nz-button type="button" (click)="handleReset()">{{ 'common.reset' | t }}</button>
                @if (canExpandSearch) {
                  <button *nzSpaceItem nz-button type="button" nzType="link" (click)="searchExpanded = !searchExpanded">
                    {{ searchExpanded ? ('ai.collapse' | t) : ('list.searchMore' | t) }}
                  </button>
                }
              </nz-space>
            </nz-form-item>
          </form>
        </nz-card>
      }

      @if (configMode) {
        <nz-card [nzTitle]="'list.systemSettings' | t">
          <div nz-card-extra>
            <button nz-button nzType="primary" [nzLoading]="submitLoading" [disabled]="!canEdit" (click)="handleConfigSave()">{{ 'common.save' | t }}</button>
          </div>
          @if (formError) {
            <nz-alert nzType="error" [nzMessage]="formError" nzShowIcon style="margin-bottom: 12px"></nz-alert>
          }
          <form nz-form nzLayout="vertical">
            @for (group of formGroups; track group.title) {
              <div class="form-group">
                <h3 class="section-title">{{ group.titleKey ? (group.titleKey | t) : group.title }}</h3>
                <div nz-row [nzGutter]="[16, 0]">
                  @for (field of group.fields; track field.name) {
                    <div nz-col [nzXs]="24" [nzMd]="isWideField(field) ? 24 : 12">
                      <nz-form-item>
                        <nz-form-label [nzRequired]="!!field.required">{{ field.displayName || field.name }}</nz-form-label>
                        <nz-form-control>
                          <app-field-input [field]="field" [value]="formData[formKeyOf(field, formData)]"
                            [typePath]="typePath" [recordId]="rowId(formData) ?? 0"
                            (valueChange)="onFormValueChange(field, $event)"></app-field-input>
                          @if (field.description) {
                            <div class="field-hint">{{ field.description }}</div>
                          }
                          @if (fieldErrors[field.name]) {
                            <div class="field-error">{{ fieldErrors[field.name] }}</div>
                          }
                        </nz-form-control>
                      </nz-form-item>
                    </div>
                  }
                </div>
              </div>
            }
          </form>
        </nz-card>
      } @else {
        <div class="toolbar">
          <nz-space>
            @if (canAdd) {
              <button *nzSpaceItem nz-button nzType="primary" (click)="handleAdd()">
                <span nz-icon nzType="plus"></span>{{ 'permission.flagAdd' | t }}</button>
            }
            @if (manageMembersTenantId) {
              <a *nzSpaceItem nz-button nzType="default" [routerLink]="membersLink">
                <span nz-icon nzType="team"></span>{{ 'tenantMember.manage' | t }}</a>
            }
            <button *nzSpaceItem nz-button (click)="loadData()">
              <span nz-icon nzType="reload"></span>{{ 'register.captchaRefresh' | t }}</button>
            @if (chartAvailable) {
              <button *nzSpaceItem nz-button (click)="toggleView()">
                <span nz-icon [nzType]="viewMode === 'table' ? 'fund' : 'table'"></span>
                {{ viewMode === 'table' ? ('list.chart' | t) : ('list.table' | t) }}
              </button>
            }
            @if (allListFields.length) {
              <app-column-setting *nzSpaceItem [fields]="allListFields" [prefs]="columnPrefs"
                (prefsChange)="onColumnPrefsChange($event)"></app-column-setting>
            }
            @for (item of customToolbar; track item.name) {
              <button *nzSpaceItem nz-button type="button" [nzDanger]="item.type === 'danger'" (click)="runToolbar(item)">
                @if (item.icon) { <span nz-icon [nzType]="item.icon"></span> }
                {{ item.displayName || item.name }}
              </button>
            }
          </nz-space>

          <nz-space>
            <nz-select *nzSpaceItem nzSize="small" style="width: 108px" data-testid="list-density"
              [ngModel]="appService.density()" (ngModelChange)="appService.setDensity($event)">
              <nz-option nzValue="compact" [nzLabel]="'density.compact' | t"></nz-option>
              <nz-option nzValue="medium" [nzLabel]="'density.medium' | t"></nz-option>
              <nz-option nzValue="comfortable" [nzLabel]="'density.comfortable' | t"></nz-option>
            </nz-select>
            @if (showAdvanced) {
              <button *nzSpaceItem nz-button nz-dropdown [nzDropdownMenu]="advancedMenu" data-testid="list-advanced">
                <span nz-icon nzType="thunderbolt"></span>{{ 'list.advanced' | t }}<span nz-icon nzType="down"></span>
              </button>
              <nz-dropdown-menu #advancedMenu="nzDropdownMenu">
                <ul nz-menu data-testid="list-advanced-menu">
                  @if (canShare) {
                    <li nz-menu-item data-action="share" (click)="openShare()">
                      <span nz-icon nzType="link"></span>{{ 'list.share' | t }}</li>
                    <li nz-menu-divider></li>
                  }
                  @if (canExport) {
                    @for (opt of exportOptions; track opt.key) {
                      <li nz-menu-item (click)="handleExport(opt.key)">{{ opt.label }}</li>
                    }
                    <li nz-menu-divider></li>
                  }
                  @if (canImport) {
                    <li nz-menu-item data-action="import" (click)="openImportPicker()">
                      <span nz-icon nzType="upload"></span>{{ 'list.import' | t }}</li>
                    <li nz-menu-divider></li>
                  }
                  @if (canDelete) {
                    <li nz-menu-item data-action="delete-selected" [nzDisabled]="!checkedIds.size"
                      [attr.aria-disabled]="!checkedIds.size"
                      (click)="checkedIds.size && confirmBatchDeleteFromMenu()">
                      <span nz-icon nzType="delete"></span>{{ 'list.deleteSelected' | t }}</li>
                    <li nz-menu-item data-action="delete-all" [nzDisabled]="!hasDeleteAllCondition"
                      [attr.aria-disabled]="!hasDeleteAllCondition"
                      [nzDanger]="true" (click)="hasDeleteAllCondition && openDeleteAll()">
                      <span nz-icon nzType="delete"></span>{{ 'list.deleteAll' | t }}</li>
                    <li nz-menu-divider></li>
                  }
                  @if (canDevelop) {
                    @for (item of developActions; track item.act) {
                      <li nz-menu-item [class.danger-item]="item.danger" (click)="handleDevelop(item.act, item.label)">{{ item.label }}</li>
                    }
                    <li nz-menu-item data-action="copy-preset" (click)="copyPagePreset()">
                      <span nz-icon nzType="copy"></span>{{ 'list.copyPreset' | t }}</li>
                  }
                </ul>
              </nz-dropdown-menu>
            }
            @if (canImport) {
              <input #importInput type="file" class="hidden-input" [accept]="importAccept" (change)="onImportFile($event)" />
            }
          </nz-space>
        </div>

        @if (selectable && checkedIds.size) {
          <div class="batch-bar">
            <span>{{ 'list.selected' | t: checkedIds.size }}</span>
            @if (canDelete) {
              <button nz-button nzType="primary" nzDanger nzSize="small" nz-popconfirm [nzPopconfirmTitle]="'list.deleteSelectedConfirm' | t" (nzOnConfirm)="handleBatchDelete()">
                <span nz-icon nzType="delete"></span>{{ 'list.deleteSelected' | t }}</button>
            }
            @for (item of customBatch; track item.name) {
              <button nz-button nzSize="small" type="button" (click)="runToolbar(item)">
                {{ item.displayName || item.name }}
              </button>
            }
            @if (canBatchEnable) {
              <button nz-button nzSize="small" type="button" [disabled]="batchEnableLoading"
                nz-popconfirm [nzPopconfirmTitle]="('list.selected' | t: checkedIds.size) + ('list.enableConfirm' | t)"
                (nzOnConfirm)="handleBatchEnable(true)">
                <span nz-icon nzType="check"></span>{{ 'list.batchEnable' | t }}</button>
              <button nz-button nzSize="small" type="button" [disabled]="batchEnableLoading"
                nz-popconfirm [nzPopconfirmTitle]="('list.selected' | t: checkedIds.size) + ('list.disableConfirm' | t)"
                (nzOnConfirm)="handleBatchEnable(false)">
                <span nz-icon nzType="stop"></span>{{ 'list.batchDisable' | t }}</button>
            }
            <button nz-button nzType="link" nzSize="small" (click)="clearSelection()">{{ 'list.clearSelection' | t }}</button>
          </div>
        }

        <nz-table
          #basicTable
          class="dynamic-list-table"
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
          [nzNoResult]="emptyTemplate"
          (nzPageIndexChange)="onPageChange($event)"
          (nzPageSizeChange)="onPageSizeChange($event)"
        >
          <thead>
            <tr>
              @if (selectable) {
                <th nzShowCheckbox [nzLeft]="true" [(nzChecked)]="allChecked" (nzCheckedChange)="onAllChecked($event)"></th>
              }
              @for (field of displayFields; track field.name) {
                <th
                  [style.width]="columnStyleWidth(field)"
                  [style.min-width]="columnMinWidthPx(field)"
                  [style.max-width]="columnMaxPx(field)"
                  [nzAlign]="columnAlign(field)"
                  [nzLeft]="field.fixed === 'left'"
                  [nzRight]="field.fixed === 'right'"
                  [title]="field.headerTitle || field.description || null">
                  {{ field.header || field.displayName || field.name }}
                </th>
              }
              @if (!isShared) {
                <th nzWidth="180px" [nzRight]="true">{{ 'common.operation' | t }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of basicTable.data; track rowId(row)) {
              <tr [class]="rowClass(row)" (dblclick)="onRowDblclick(row)">
                @if (selectable) {
                  <td nzShowCheckbox [nzLeft]="true" [nzChecked]="checkedIds.has(rowId(row))" (nzCheckedChange)="onItemChecked(rowId(row), $event)"></td>
                }
                @for (field of displayFields; track field.name; let first = $first) {
                  <td [ngClass]="cellCss(field, row)" [nzAlign]="columnAlign(field)" [nzLeft]="field.fixed === 'left'" [nzRight]="field.fixed === 'right'"
                    [style.width]="columnStyleWidth(field)"
                    [style.min-width]="columnMinWidthPx(field)"
                    [style.max-width]="columnMaxPx(field)"
                    [title]="columnTooltip(field, row)">
                    @if (first && treeField) {
                      <span [style.padding-left.px]="(row['__depth'] || 0) * 16">
                        @if (row['__hasChildren']) {
                          <button nz-button nzType="text" nzSize="small" class="tree-toggle" [aria-label]="'list.treeToggle' | t" (click)="toggleExpand(row, $event)">
                            {{ expandedKeys.has(rowId(row)) ? '▾' : '▸' }}
                          </button>
                        }
                        <app-table-cell [field]="field" [row]="row" [auditDetail]="logRoleOf(field) === 'detail'" (linkClick)="onFieldLink(field, row, $event)"></app-table-cell>
                      </span>
                    } @else if (canToggleEnable(field)) {
                      <nz-switch nzSize="small" [ngModel]="enableValue(row)" [nzLoading]="isEnableSaving(row)"
                        (ngModelChange)="onToggleEnable(row, field, $event)"></nz-switch>
                    } @else if (logRoleOf(field) === 'conclusion') {
                      <!-- 审计场景：成功/失败结论列醒目、结论前置 -->
                      @if (logConclusionOf(field, row); as conclusion) {
                        <span class="log-conclusion"
                          [class.log-conclusion--pass]="conclusion.success === true"
                          [class.log-conclusion--fail]="conclusion.success === false">
                          <span nz-icon [nzType]="conclusion.success === false ? 'close-circle' : 'check-circle'"></span>
                          {{ conclusion.success === undefined
                            ? this.logText(field, row)
                            : (conclusion.success ? ('log.conclusionSuccess' | t) : ('log.conclusionFailed' | t)) }}
                        </span>
                      }
                    } @else {
                      <app-table-cell [field]="field" [row]="row" [auditDetail]="logRoleOf(field) === 'detail'" (linkClick)="onFieldLink(field, row, $event)"></app-table-cell>
                    }
                  </td>
                }
                @if (!isShared) {
                <td [nzRight]="true">
                  @if (typePath === '/Admin/User') {
                    <a nz-button nzType="link" nzSize="small" [routerLink]="['/Admin/User/Detail']" [queryParams]="{ Id: rowId(row) }" data-testid="user-detail-link">{{ 'userDetail.title' | t }}</a>
                  }
                  <button nz-button nzType="link" nzSize="small" (click)="handleDetail(row)">{{ 'ai.ctxDetail' | t }}</button>
                  @if (typePath === '/Admin/Tenant' && memberLinkOf(row)) {
                    <a nz-button nzType="link" nzSize="small" [routerLink]="memberLinkOf(row)">{{ 'tenantMember.manage' | t }}</a>
                  }
                  @if (typePath === '/Admin/Role') {
                    <button nz-button nzType="link" nzSize="small" (click)="openPermission(row)">{{ 'list.permission' | t }}</button>
                  }
                  @if (typePath === '/Admin/User') {
                    <button nz-button nzType="link" nzSize="small" (click)="openUserRoles(row)">{{ 'common.role' | t }}</button>
                  }
                  @if (canEdit) {
                    <button nz-button nzType="link" nzSize="small" (click)="handleEdit(row)">{{ 'common.edit' | t }}</button>
                  }
                  @if (canDelete) {
                    @if (isDeleted(row)) {
                      <button nz-button nzType="link" nzSize="small" nz-popconfirm [nzPopconfirmTitle]="'list.restoreConfirm' | t" (nzOnConfirm)="handleRestore(row)">{{ 'list.restore' | t }}</button>
                    } @else {
                      <button nz-button nzType="link" nzDanger nzSize="small" nz-popconfirm [nzPopconfirmTitle]="'list.deleteConfirm' | t" (nzOnConfirm)="handleDelete(row)">{{ 'permission.flagDelete' | t }}</button>
                    }
                  }
                </td>
                }
              </tr>
            }
            @if (showFooter && statData) {
              <tr class="stat-row">
                @if (selectable) {
                  <td></td>
                }
                @for (field of displayFields; track field.name; let idx = $index) {
                  <td [nzAlign]="columnAlign(field)">
                    @if (idx === 0) {
                      {{ 'list.statTotal' | t }}
                    } @else {
                      {{ statText(field) }}
                    }
                  </td>
                }
                @if (!isShared) {
                  <td></td>
                }
              </tr>
            }
          </tbody>
        </nz-table>
      }
    }

    <ng-template #emptyTemplate>
      <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty>
    </ng-template>

    <!-- 新增 / 编辑 -->
    <nz-modal [(nzVisible)]="formVisible" [nzTitle]="isEdit ? ('common.edit' | t) : ('permission.flagAdd' | t)" nzWrapClassName="cube-form-modal"
      (nzOnCancel)="closeForm()" (nzOnOk)="handleFormSubmit()" [nzOkLoading]="submitLoading">
      <ng-container *nzModalContent>
        @if (formError) {
          <nz-alert nzType="error" [nzMessage]="formError" nzShowIcon style="margin-bottom: 12px" />
        }
        @if (fieldErrorCount) {
          <nz-alert nzType="warning" [nzMessage]="'form.hasErrors' | t: fieldErrorCount" nzShowIcon style="margin-bottom: 12px" />
        }
        <form nz-form nzLayout="vertical">
          @for (group of formGroups; track group.title) {
            @if (formGroups.length > 1) {
              <div class="form-group-title">{{ group.titleKey ? (group.titleKey | t) : group.title }}</div>
            }
            <div nz-row [nzGutter]="[16, 0]">
              @for (field of group.fields; track field.name) {
                <div nz-col [nzXs]="24" [nzMd]="24" [nzLg]="isWideField(field) ? 24 : 12" [nzXl]="isWideField(field) ? 24 : 8">
                  <nz-form-item>
                    <nz-form-label [nzRequired]="isRequired(field)">{{ field.displayName || field.name }}</nz-form-label>
                    <nz-form-control>
                      <app-field-input [field]="field" [value]="formData[formKeyOf(field, formData)]"
                        [typePath]="typePath" [recordId]="rowId(formData) ?? 0"
                        (valueChange)="onFormValueChange(field, $event)"></app-field-input>
                      @if (field.description) {
                        <div class="field-hint">{{ field.description }}</div>
                      }
                      @if (fieldErrors[field.name]) {
                        <div class="field-error">{{ fieldErrors[field.name] }}</div>
                      }
                    </nz-form-control>
                  </nz-form-item>
                </div>
              }
            </div>
          }
        </form>
      </ng-container>
      <div *nzModalFooter class="form-modal-footer">
        <span class="required-hint">{{ 'form.requiredMark' | t }}</span>
        <div class="form-modal-actions">
          <button nz-button type="button" (click)="closeForm()">{{ 'common.cancel' | t }}</button>
          <button nz-button nzType="primary" type="button" [nzLoading]="submitLoading" (click)="handleFormSubmit()">{{ 'common.save' | t }}</button>
        </div>
      </div>
    </nz-modal>

    <!-- 未保存确认 -->
    <nz-modal [(nzVisible)]="unsavedVisible" [nzTitle]="'form.unsavedTitle' | t" [nzWidth]="440" (nzOnCancel)="unsavedVisible = false">
      <ng-container *nzModalContent>
        <p>{{ 'form.unsavedContent' | t }}</p>
      </ng-container>
      <div *nzModalFooter>
        <button nz-button type="button" (click)="unsavedVisible = false">{{ 'form.unsavedKeep' | t }}</button>
        <button nz-button nzType="primary" nzDanger type="button" (click)="discardAndClose()">{{ 'form.unsavedDiscard' | t }}</button>
      </div>
    </nz-modal>

    <!-- 详情 -->
    <nz-modal [(nzVisible)]="detailVisible" [nzTitle]="'ai.ctxDetail' | t" [nzWidth]="720" [nzFooter]="null" (nzOnCancel)="closeDetail()">
      <ng-container *nzModalContent>
        @for (group of detailGroups; track group.title) {
          @if (detailGroups.length > 1) {
            <div class="form-group-title">{{ group.titleKey ? (group.titleKey | t) : group.title }}</div>
          }
          <nz-descriptions nzBordered [nzColumn]="1">
            @for (field of group.fields; track field.name) {
              <nz-descriptions-item [nzTitle]="field.displayName || field.name">
                @if (detailKind(field) === 'markdown') {
                  <div class="ai-md" [innerHTML]="detailHtml(field)"></div>
                } @else if (detailKind(field) === 'html') {
                  <div [innerHTML]="detailHtml(field)"></div>
                } @else if (detailKind(field) === 'image' && detailImage(field)) {
                  <img class="detail-image" [src]="detailImage(field)" [alt]="field.displayName || field.name" />
                } @else if (detailKind(field) === 'json') {
                  <pre class="detail-json">{{ detailJson(field) }}</pre>
                } @else {
                  {{ detailText(field) || '-' }}
                }
              </nz-descriptions-item>
            }
          </nz-descriptions>
        }
      </ng-container>
    </nz-modal>

    <!-- 删除全部 -->
    <nz-modal [(nzVisible)]="deleteAllVisible" [nzTitle]="'list.deleteAll' | t" [nzOkDanger]="true" [nzOkLoading]="deletingAll"
      [nzOkText]="'permission.flagDelete' | t" (nzOnCancel)="deleteAllVisible = false" (nzOnOk)="confirmDeleteAll()" [nzWidth]="440">
      <ng-container *nzModalContent>
        <p>{{ deleteAllMessage }}</p>
        <p class="muted">{{ 'list.condition' | t }}{{ deleteAllConditionText }}</p>
      </ng-container>
    </nz-modal>

    <!-- 当前列表分享 -->
    <nz-modal [(nzVisible)]="shareVisible" [nzTitle]="'list.share' | t" [nzFooter]="null" (nzOnCancel)="closeShare()" [nzWidth]="600">
      <ng-container *nzModalContent>
        <nz-spin [nzSpinning]="shareLoading">
          @if (shareError) {
            <nz-alert nzType="error" [nzMessage]="shareError" nzShowIcon></nz-alert>
          }
          @if (shareResult) {
            <div style="display: flex; flex-direction: column; gap: 12px">
              <p class="muted" style="margin: 0">{{ 'list.shareTip' | t }}</p>
              <input nz-input readonly [value]="shareResult.url" data-testid="share-url" />
              <p class="muted" style="margin: 0">{{ 'list.shareExpire' | t: shareExpireText }}</p>
              <div style="display: flex; gap: 8px; justify-content: flex-end">
                <button nz-button nzType="primary" (click)="copyShare()">{{ 'list.shareCopy' | t }}</button>
                <button nz-button nzDanger [nzLoading]="shareRevoking" (click)="revokeShare()">{{ 'list.shareRevoke' | t }}</button>
                <button nz-button (click)="closeShare()">{{ 'common.close' | t }}</button>
              </div>
            </div>
          }
        </nz-spin>
      </ng-container>
    </nz-modal>

    <!-- 导入结果：汇总 + 可滚动明细分表 + 失败行 CSV（C-07） -->
    <nz-modal [(nzVisible)]="importResultVisible" [nzTitle]="'list.importResult' | t" [nzFooter]="null" (nzOnCancel)="importResultVisible = false" [nzWidth]="680">
      <ng-container *nzModalContent>
        @if (importResult) {
          <div class="import-summary">
            <span>{{ 'import.total' | t }}<b>{{ importResult.total }}</b></span>
            <span class="is-success">{{ 'import.success' | t }}<b>{{ importResult.success }}</b></span>
            <span>{{ 'import.invalid' | t }}<b>{{ importResult.invalid }}</b></span>
            <span [class.is-danger]="importResult.failed > 0">{{ 'import.failed' | t }}<b>{{ importResult.failed }}</b></span>
          </div>
          @if (importResult.message) {
            <p class="muted import-message">{{ importResult.message }}</p>
          }
          @if (importResult.errors.length) {
            <div class="import-errors-head">
              <span>{{ 'import.skipHint' | t }}</span>
              <button nz-button nzType="link" nzSize="small" (click)="downloadImportErrors()">{{ 'import.downloadErrors' | t }}</button>
            </div>
            <div class="import-errors">
              <table class="import-table">
                <thead>
                  <tr><th style="width: 72px">{{ 'import.line' | t }}</th><th style="width: 140px">{{ 'import.source' | t }}</th><th>{{ 'import.reason' | t }}</th></tr>
                </thead>
                <tbody>
                  @for (row of importResult.errors; track $index) {
                    <tr>
                      <td class="import-line">{{ row.line > 0 ? row.line : '—' }}</td>
                      <td>{{ row.sheet || '—' }}</td>
                      <td class="import-error-cell">{{ row.message }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
          <div class="import-footer">
            <button nz-button type="button" (click)="importResultVisible = false">{{ 'common.close' | t }}</button>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .list-page-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--sp-4);
        margin-bottom: var(--sp-3);
      }
      .list-page-header__left {
        flex: 1 1 auto;
        min-width: 0;
      }
      .list-page-header__title {
        margin: 0;
        overflow: hidden;
        color: var(--text-1);
        font-size: var(--fs-page-title);
        font-weight: 600;
        line-height: 1.35;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .list-page-header__right {
        flex: 0 1 auto;
        min-width: 0;
        max-width: 60%;
        padding-top: 2px;
      }
      .list-page-header__remark {
        display: block;
        overflow: hidden;
        color: var(--text-3);
        font-size: var(--fs-caption);
        line-height: 1.5;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      @media (max-width: 640px) {
        .list-page-header {
          flex-wrap: wrap;
          gap: var(--sp-1) var(--sp-3);
        }
        .list-page-header__left,
        .list-page-header__right {
          flex: 1 1 100%;
          max-width: 100%;
          padding-top: 0;
        }
      }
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
        color: var(--text-3);
      }
      .keyword-input {
        width: 220px;
        min-width: 160px;
      }
      /* 审计场景：结论列醒目 */
      .log-conclusion {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 2px 11px 2px 8px;
        border: 1px solid transparent;
        border-radius: 999px;
        font-weight: 600;
        font-size: 12px;
        line-height: 20px;
        white-space: nowrap;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
      }
      .log-conclusion--pass {
        color: #047857;
        border-color: #a7f3d0;
        background: linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%);
      }
      .log-conclusion--fail {
        color: #b91c1c;
        border-color: #fecaca;
        background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%);
      }
      @media (max-width: 640px) {
        .keyword-input {
          width: 100%;
        }
      }
      .hidden-input {
        display: none;
      }
      .stat-row > td {
        background: var(--bg-fill-2);
        font-weight: 600;
      }
      .danger-item {
        color: var(--danger);
      }
      .tree-toggle {
        min-width: 20px;
        padding: 0 4px;
      }
      .field-hint {
        margin-top: 4px;
        font-size: 12px;
        color: var(--text-3);
      }
      .field-error {
        margin-top: 4px;
        font-size: 12px;
        color: var(--danger);
      }
      .form-group {
        margin-bottom: var(--sp-4);
      }
      .form-group-title {
        margin: var(--sp-3) 0 var(--sp-2);
        font-size: var(--fs-card-title);
        font-weight: 600;
        color: var(--text-1);
      }
      .form-modal-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--sp-3);
      }
      .form-modal-actions {
        display: flex;
        gap: var(--sp-2);
      }
      .required-hint {
        font-size: var(--fs-caption);
        color: var(--danger);
      }
      .batch-bar {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        padding: 8px 12px;
        margin-bottom: 8px;
        background: var(--brand-bg);
        border: 1px solid var(--brand);
        border-radius: var(--radius);
      }
      .degrade-actions {
        display: flex;
        justify-content: center;
        gap: 8px;
        margin-top: var(--sp-4);
      }
      .detail-image {
        max-width: 320px;
        max-height: 240px;
        object-fit: contain;
      }
      .detail-json {
        max-height: 320px;
        overflow: auto;
        margin: 0;
        padding: 8px;
        border: 1px solid var(--border-color-split, #f0f0f0);
        border-radius: 4px;
        background: var(--background-color-base, #fafafa);
        font-family: var(--font-mono, Consolas, Monaco, monospace);
        font-size: 12px;
        line-height: 1.5;
        white-space: pre-wrap;
        word-break: break-all;
      }
      .import-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 20px;
        margin-bottom: 8px;
        padding: 8px 12px;
        border-radius: var(--radius);
        background: var(--bg-fill-2);
      }
      .import-summary .is-success {
        color: var(--success);
      }
      .import-summary .is-danger {
        color: var(--danger);
      }
      .import-message {
        margin: 0 0 8px;
        font-size: 12px;
      }
      .import-errors-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
        font-size: 12px;
        color: var(--text-3);
      }
      .import-errors {
        max-height: 260px;
        overflow: auto;
        border: 1px solid var(--border);
        border-radius: var(--radius);
      }
      .import-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }
      .import-table th {
        position: sticky;
        top: 0;
        z-index: 1;
        padding: 6px 8px;
        text-align: left;
        font-weight: 600;
        background: var(--table-head, var(--bg-fill-2));
        border-bottom: 1px solid var(--border);
      }
      .import-table td {
        padding: 6px 8px;
        border-bottom: 1px solid var(--border);
        vertical-align: top;
      }
      .import-table tr:last-child td {
        border-bottom: 0;
      }
      .import-line {
        color: var(--danger);
        white-space: nowrap;
      }
      .import-error-cell {
        word-break: break-word;
      }
      .import-footer {
        display: flex;
        justify-content: flex-end;
        margin-top: 12px;
      }
    `,
  ],
})
export class DynamicPageComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChildren('chartContainer') chartContainers!: QueryList<ElementRef<HTMLDivElement>>;
  @ViewChild('importInput') importInput?: ElementRef<HTMLInputElement>;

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
  detailGroups: FieldGroup[] = [];
  formGroups: FieldGroup[] = [];
  columnPrefs: ColumnPrefs = { hidden: [], order: [], fixed: {} };

  toolbarItems: ToolbarItem[] = [];
  customToolbar: ToolbarItem[] = [];
  customBatch: ToolbarItem[] = [];
  rowClassField = '';

  /** 批量启用/停用请求中 */
  batchEnableLoading = false;
  /** 行内启停请求中的行主键 */
  enableSavingIds = new Set<any>();

  tableData: Record<string, any>[] = [];
  displayData: Record<string, any>[] = [];
  expandedKeys = new Set<any>();
  treeKeys = new Set<any>();
  treeField: string | undefined;
  softDeleteField: string | undefined;
  loading = false;
  importing = false;
  deletingAll = false;
  pageIndex = 1;
  pageSize = 20;
  total = 0;
  statData: Record<string, any> | null = null;

  searchForm: Record<string, any> = {};
  searchExpanded = false;
  searchCollapseAt = 6;
  checkedIds = new Set<any>();
  allChecked = false;

  formVisible = false;
  isEdit = false;
  formData: Record<string, any> = {};
  submitLoading = false;
  formError = '';
  fieldErrors: Record<string, string> = {};
  private _dirty = false;
  unsavedVisible = false;

  get dirty(): boolean {
    return this._dirty;
  }

  set dirty(value: boolean) {
    this._dirty = value;
    this.dirtyState.set(`dynamic:${this.typePath}`, value);
  }

  detailVisible = false;
  detailData: Record<string, any> = {};

  deleteAllVisible = false;
  deleteAllMessage = '';
  deleteAllConditionText = '';

  /** 列表分享：凭据只保存在内存并从 X-Share 头发送，不进入后续请求地址 */
  shareToken = '';
  shareQuery: Record<string, unknown> = {};
  shareVisible = false;
  shareLoading = false;
  shareRevoking = false;
  shareError = '';
  shareResult: ListShareResult | null = null;

  importResult: ImportResult | null = null;
  importResultVisible = false;
  importAccept = IMPORT_ACCEPT.join(',');

  degrade: { path: string; reason: string } | null = null;
  loadError = '';
  /** 无 /meta 的专页（H-06）：定时作业 / 工作台部件 */
  specialPage: 'cronjob' | 'widget' | '' = '';

  // 权限与页面开关
  canAdd = false;
  canEdit = false;
  canDelete = false;
  canExport = false;
  canImport = false;
  canDevelop = false;
  canShare = false;

  get selectable(): boolean {
    return this.setting.enableSelect !== false && !this.setting.isReadOnly;
  }

  get showToolbar(): boolean {
    return this.setting.enableToolbar !== false;
  }

  /** 当前页面是否来自分享链接（只读、锁定分享者的查询条件） */
  get isShared(): boolean {
    return this.shareToken.length > 0;
  }

  /** 分享链接过期时间展示 */
  get shareExpireText(): string {
    return formatDateTime(this.shareResult?.expire);
  }

  /** 高级菜单：导入导出与危险操作的唯一入口，存在任一可用动作时显示 */
  get showAdvanced(): boolean {
    return this.showToolbar && (this.canShare || this.canExport || this.canImport || this.canDelete || this.canDevelop);
  }

  /** 删除全部必须先有查询条件，菜单项据此禁用 */
  get hasDeleteAllCondition(): boolean {
    return Object.keys(this.searchParams()).length > 0;
  }

  get showFooter(): boolean {
    return this.setting.enableFooter !== false;
  }

  /** 批量启用/停用：实体含 Boolean 类型的 Enable 字段且拥有修改权限 */
  get canBatchEnable(): boolean {
    return this.canEdit && this.allListFields.some((field) => isEnableField(field) && field.readOnly !== true);
  }

  get importAcceptText(): string {
    return IMPORT_ACCEPT.join(' / ');
  }

  /** 列表页头：当前路由匹配的菜单名与描述；配置页与专页不显示 */
  get pageMenu(): PageMenuInfo | null {
    if (this.configMode || this.specialPage) return null;
    return resolvePageMenu(this.userService.menus(), this.typePath);
  }

  /** 关键字查询项：单独放在动作区、紧邻搜索按钮，不参与条件折叠 */
  get keywordSearchField(): DataField | undefined {
    return findKeywordField(this.searchFields);
  }

  /** 普通条件字段（不含关键字） */
  get conditionSearchFields(): DataField[] {
    return conditionFieldsOf(this.searchFields);
  }

  get visibleSearchFields(): DataField[] {
    const fields = this.conditionSearchFields.filter((field) => resolveSearchControl(field) !== 'hidden');
    if (this.searchExpanded || fields.length <= this.searchCollapseAt) return fields;
    return fields.slice(0, this.searchCollapseAt);
  }

  get canExpandSearch(): boolean {
    return this.conditionSearchFields.filter((field) => resolveSearchControl(field) !== 'hidden').length > this.searchCollapseAt;
  }

  get keywordPlaceholder(): string {
    const field = this.keywordSearchField;
    return this.t('form.inputPrefix', field?.displayName || this.t('common.keyword'));
  }

  get fieldErrorCount(): number {
    return Object.keys(this.fieldErrors).filter((key) => !!this.fieldErrors[key]).length;
  }

  exportOptions = EXPORT_FORMATS;
  get developActions() {
    return DEVELOP_ACTIONS.map((item) => ({ ...item, label: this.t(item.labelKey) }));
  }

  chartList: any[] = [];
  viewMode: 'table' | 'chart' = 'table';
  /** 探测 `{prefix}/charts` 是否返回数据；无数据不显示图表入口 */
  chartAvailable = false;
  private mapReady = false;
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
    return `${width + (this.selectable ? 60 : 0) + (this.isShared ? 0 : 200)}px`;
  }

  private routeSub?: Subscription;
  private querySub?: Subscription;
  private queryAppliedFor = '';
  /** 新增表单的查询参数预填（如租户关系页 tenantId） */
  private addQueryDefaults: Record<string, unknown> = {};
  private unregisterFill?: () => void;
  private languageHandler = () => {
    if (this.specialPage) return;
    this.loadFields().then(() => this.loadData()).catch((error) => void this.handleLoadError(error));
  };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService,
    private userService: UserService,
    private prefs: PrefsService,
    private ai: AiService,
    private message: NzMessageService,
    private dirtyState: DirtyStateService,
    private i18n: I18nService,
    public appService: AppService,
  ) {
    // 用户信息与菜单可能晚于页面初始化返回，权限就绪后重算按钮可见性
    effect(() => {
      const user = this.userService.user();
      const menus = this.userService.menus();
      if (user && menus.length) this.updatePermissions();
    });
  }

  private t(key: string, ...args: unknown[]): string {
    return this.i18n.t(key, ...args);
  }

  ngOnInit() {
    this.syncShareState();
    this.routeSub = this.route.url.subscribe((segments) => {
      this.dirty = false;
      // 路由或查询参数变化时丢弃上一页的预填值，避免 tenantId 串到其它实体页
      this.queryAppliedFor = '';
      this.addQueryDefaults = {};
      this.typePath = '/' + segments.map((s) => s.path).join('/');
      this.syncShareState();
      this.degrade = null;
      this.pageIndex = 1;
      this.searchForm = {};
      this.searchExpanded = false;
      this.checkedIds.clear();
      this.specialPage = detectSpecialPage(this.typePath);
      if (this.specialPage) {
        this.loadError = '';
        return;
      }
      this.updatePermissions();
      this.loadFields()
        .then(() => this.loadData())
        .catch((error) => void this.handleLoadError(error));
      void this.loadChartData();
    });
    // 同一实体页在普通列表与分享链接之间切换时，路径不变但 token 变了
    this.querySub = this.route.queryParamMap.subscribe(() => {
      const previous = this.shareToken;
      this.syncShareState();
      if (this.shareToken === previous) return;
      this.pageIndex = 1;
      this.searchForm = {};
      this.queryAppliedFor = '';
      this.loadFields()
        .then(() => this.loadData())
        .catch((error) => void this.handleLoadError(error));
    });
    window.addEventListener('resize', this.resizeHandler);
    window.addEventListener('cube:language-changed', this.languageHandler);

    this.unregisterFill = this.ai.registerFillTarget((values) => {
      if (this.detailVisible) return false;
      if (!this.formVisible) this.handleAdd();
      const count = mergeAiFillValues(this.formData, values);
      if (count) {
        this.formData = { ...this.formData };
        this.dirty = true;
        this.syncAiContext();
      }
      return count > 0;
    });
  }

  ngOnDestroy() {
    this.routeSub?.unsubscribe();
    this.querySub?.unsubscribe();
    window.removeEventListener('resize', this.resizeHandler);
    window.removeEventListener('cube:language-changed', this.languageHandler);
    this.unregisterFill?.();
    this.disposeCharts();
    this.ai.resetPageContext();
    this.dirty = false;
  }

  /** 从当前路由同步分享凭据与锁定查询条件 */
  private syncShareState() {
    const query = this.route.snapshot.queryParams as Record<string, unknown>;
    const token = readShareToken(query?.['token']);
    const changed = token !== this.shareToken;
    this.shareToken = token;
    this.shareQuery = readShareQuery(query);
    if (changed) {
      this.shareVisible = false;
      this.shareResult = null;
      this.shareError = '';
    }
  }

  ngAfterViewChecked() {
    if (this.viewMode === 'chart' && this.chartList.length && this.chartContainers?.length && !this.chartsInitialized) {
      this.initCharts().catch(() => undefined);
      this.chartsInitialized = true;
    }
  }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent) {
    if (this.formVisible && this.dirty) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  /** 页面元数据加载失败：401/403 与真正不存在的路由跳错误页，接口型控制器显示降级说明 */
  private async handleLoadError(error: unknown) {
    const resolved = resolveError(error);
    if (resolved.kind === 'unauthorized' || resolved.kind === 'forbidden') {
      await this.router.navigate(['/error', resolved.status || (resolved.kind === 'forbidden' ? 403 : 401)]);
      return;
    }
    if (resolved.kind === 'not-found' && !this.menuHasPath(this.typePath)) {
      await this.router.navigate(['/error', 404]);
      return;
    }
    this.degrade = {
      path: this.typePath,
      reason: resolved.message || this.t('list.noMetaHint'),
    };
  }

  /** 当前路径是否来自菜单（区分“接口型控制器”和“不存在的路由”） */
  private menuHasPath(path: string): boolean {
    const target = (path ?? '').toLowerCase().replace(/\/+$/, '');
    if (!target) return false;
    const walk = (items: { url?: string; children?: unknown[] }[]): boolean => {
      for (const item of items ?? []) {
        const url = (item.url ?? '').toLowerCase().replace(/\/+$/, '');
        if (url && target.endsWith(url)) return true;
        if (Array.isArray(item.children) && walk(item.children as { url?: string; children?: unknown[] }[])) return true;
      }
      return false;
    };
    return walk(this.userService.menus() as unknown as { url?: string; children?: unknown[] }[]);
  }

  reloadPage() {
    this.degrade = null;
    this.loadFields()
      .then(() => this.loadData())
      .catch((error) => void this.handleLoadError(error));
  }

  // ── 权限 ──
  private updatePermissions() {
    if (this.isShared) {
      this.canAdd = this.canEdit = this.canDelete = false;
      this.canExport = this.canImport = this.canDevelop = this.canShare = false;
      return;
    }
    const perms = this.userService.getMenuPermission(this.typePath);
    const readOnly = this.setting.isReadOnly === true;
    this.canAdd = !readOnly && String(Auth.ADD) in perms && this.setting.enableAdd !== false;
    this.canEdit = !readOnly && String(Auth.EDIT) in perms;
    this.canDelete = !readOnly && String(Auth.DELETE) in perms;
    // 菜单权限只下发 1/2/4/8（查看/添加/修改/删除），导出(16)/导入(32) 通常不下发：
    // 未下发时按"可查看"放行，是否真能导出/导入由后端 EntityAuthorize 判定，否则按钮永远不出现（C-05/C-06/C-07）
    this.canExport = this.actionAllowed(perms, Auth.EXPORT, 1);
    this.canImport = this.actionAllowed(perms, Auth.IMPORT, 1);
    this.canDevelop = this.setting.develop === true && this.setting.isSystem === true && !readOnly;
    this.canShare = true;
  }

  /**
   * 判断权限表中是否命中任一动作位
   * @param perms 菜单权限表（动作位 → 描述）
   * @param codes 候选动作位
   * @returns 命中任一动作位返回 true
   */
  private actionAllowed(perms: Record<string, string>, ...codes: number[]): boolean {
    const keys = Object.keys(perms ?? {});
    if (!keys.length) return false;
    return codes.some((code) => keys.includes(String(code)));
  }

  // ── 元数据与列设置 ──
  async loadFields() {
    if (!this.userService.menus().length) {
      await this.userService.fetchMenus().catch(() => undefined);
    }
    let meta: unknown;
    if (this.shareToken) {
      // 分享页元数据匿名可访问；凭据只走 X-Share 请求头
      const res = await this.api.api.client.get<{ data?: unknown }>(
        `/api${this.typePath}/shared/meta`,
        { headers: { 'X-Share': this.shareToken } },
      );
      meta = res.data?.data;
    } else {
      const res = await this.api.page.getPage(this.typePath);
      meta = res.data as unknown;
    }

    if (!meta || typeof meta === 'string') {
      this.degrade = { path: this.typePath, reason: this.t('list.degradeApi') };
      return;
    }

    const data = meta as {
      setting?: PageSetting;
      entity?: EntityMeta;
      list?: DataField[];
      search?: DataField[];
      addForm?: DataField[];
      editForm?: DataField[];
      detail?: DataField[];
      toolbar?: ToolbarItem[];
      ui?: Record<string, unknown>;
    };

    const preset: PagePreset | null = getPagePreset(this.typePath);
    this.setting = { ...(data.setting ?? {}), ...(preset?.setting ?? {}) } as PageSetting;
    if (this.isShared) this.setting = { ...this.setting, isReadOnly: true };
    this.entity = data.entity ?? {};
    this.allListFields = applyFieldPreset(data.list ?? [], preset?.list);
    this.searchFields = this.applySearchPreset(data.search ?? [], preset);
    this.applyQuerySearchValues();
    this.addFields = applyFieldPreset(data.addForm ?? [], preset?.form);
    this.editFields = applyFieldPreset(data.editForm ?? [], preset?.form);
    this.detailFields = applyFieldPreset(data.detail ?? [], preset?.form);
    this.detailGroups = this.groupFields(this.detailFields);
    this.toolbarItems = data.toolbar ?? [];
    this.customToolbar = this.toolbarItems.filter((item) => !(item.include ?? []).includes('keys'));
    this.customBatch = this.toolbarItems.filter((item) => (item.include ?? []).includes('keys'));
    this.rowClassField = String(data.ui?.['rowClassField'] ?? '');
    if (data.ui?.['searchCollapseAt']) this.searchCollapseAt = Number(data.ui['searchCollapseAt']) || 6;
    this.configMode = !this.allListFields.length && this.editFields.length > 0;
    if (!this.allListFields.length && !this.editFields.length && !this.addFields.length) {
      this.degrade = { path: this.typePath, reason: this.t('list.degradeFields') };
      return;
    }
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
    if (this.treeField) this.pageSize = 10000;
    this.softDeleteField = this.allListFields.find((field) =>
      ['deleted', 'isdeleted'].includes((field.name ?? '').toLowerCase()),
    )?.name;

    if (this.configMode) {
      this.formGroups = this.groupFields(this.editFields);
    }
  }

  /** 首次加载某页面时把 URL 查询参数回填到搜索表单（如工作台跳转带 userId/dtStart） */
  private applyQuerySearchValues() {
    // 新增表单预填每次加载都重新计算，不参与 queryAppliedFor 早退（同一实体不同 tenantId 也要更新）
    const query = this.route.snapshot.queryParams as Record<string, unknown>;
    this.addQueryDefaults = query ? queryDefaults(this.addFields, query) : {};

    if (this.queryAppliedFor === this.typePath) return;
    this.queryAppliedFor = this.typePath;
    if (!query || !Object.keys(query).length) return;
    const values = mapQueryParamsToSearchValues(this.searchFields, query);
    if (Object.keys(values).length) this.searchForm = { ...this.searchForm, ...values };
  }

  /** preset.search 支持 remove/append */
  private applySearchPreset(fields: DataField[], preset: PagePreset | null): DataField[] {
    let result = fields;
    const spec = preset?.search;
    if (spec?.remove?.length) {
      const remove = new Set(spec.remove.map((name) => name.toLowerCase()));
      result = result.filter((field) => !remove.has(field.name.toLowerCase()));
    }
    if (spec?.append?.length) result = [...result, ...spec.append];
    return result;
  }

  private applyColumns() {
    this.displayFields = applyColumnPrefs(this.allListFields, this.columnPrefs).filter((field) => field.visible !== false);
  }

  async onColumnPrefsChange(prefs: ColumnPrefs) {
    this.columnPrefs = prefs;
    this.applyColumns();
    await this.prefs.saveColumns(this.typePath, prefs);
  }

  private groupFields(fields: DataField[]): FieldGroup[] {
    if (!fields.some((field) => !!field.category?.trim())) return [{ title: '', titleKey: 'form.sectionBasic', fields }];
    const groups: FieldGroup[] = [];
    for (const field of fields) {
      const title = field.category?.trim() || '';
      const titleKey = title ? undefined : 'form.sectionOther';
      let group = groups.find((item) => item.title === title && item.titleKey === titleKey);
      if (!group) groups.push(group = { title, titleKey, fields: [] });
      group.fields.push(field);
    }
    // 未分类字段归入默认组并置首
    const index = groups.findIndex((item) => !item.title);
    if (index > 0) groups.unshift(...groups.splice(index, 1));
    return groups;
  }

  isWideField(field: DataField): boolean {
    const typeName = (field.typeName ?? '').toLowerCase();
    const itemType = (field.itemType ?? '').toLowerCase();
    if (/html|markdown|json|richtext|rtext|textarea|code/.test(itemType)) return true;
    return typeName === 'string' && ((field.length ?? 0) > 200 || (field.length ?? 0) < 0);
  }

  isRequired(field: DataField): boolean {
    if (field.required) return true;
    if (field.requiredWhen) {
      try {
        return field.requiredWhen(this.formData);
      } catch {
        return false;
      }
    }
    return false;
  }

  // ── 数据 ──
  async loadData() {
    if (!this.typePath || this.degrade) return;
    if (this.configMode) {
      await this.loadConfig();
      return;
    }
    this.loading = true;
    this.loadError = '';
    try {
      const query = this.isShared ? this.shareQuery : this.searchParams();
      const params = withPagination(query, this.pageIndex, this.pageSize);
      if (this.isShared) {
        const res = await this.api.api.client.get<{
          data?: Record<string, any>[];
          page?: { totalCount?: number };
          stat?: Record<string, any> | null;
        }>(`/api${this.typePath}/shared`, {
          headers: { 'X-Share': this.shareToken },
          params,
        });
        const body = res.data ?? {};
        this.tableData = body.data || [];
        this.statData = body.stat ?? null;
        this.total = body.page?.totalCount || 0;
      } else {
        const res = await this.api.page.getList(this.typePath, params);
        this.tableData = res.data || [];
        this.statData = (res as unknown as { stat?: Record<string, any> }).stat ?? null;
        if (res.page) this.total = res.page.totalCount || 0;
      }
      this.buildDisplayData();
      this.checkedIds.clear();
      this.allChecked = false;
      this.syncAiContext();
    } catch (error) {
      const resolved = resolveError(error);
      this.loadError = resolved.message || this.t('list.dataLoadFailed');
      this.message.error(this.loadError);
    } finally {
      this.loading = false;
    }
  }

  private searchParams(): Record<string, unknown> {
    return buildSearchParams(this.searchFields, this.searchForm);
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
      this.dirty = false;
      this.syncAiContext();
    } catch (error) {
      this.formError = resolveError(error).message || this.t('list.configLoadFailed');
    } finally {
      this.loading = false;
    }
  }

  private validateForm(fields: DataField[]): { name: string; message: string }[] {
    const invalid: { name: string; message: string }[] = [...validateRequiredFields(fields, this.formData)];
    for (const field of fields) {
      if ((field.itemType ?? '').toLowerCase() === 'json') {
        const raw = getFieldValue(this.formData, field.name);
        if (raw !== null && raw !== undefined && String(raw).trim() && !isValidJsonText(raw)) {
          if (!invalid.some((item) => item.name === field.name)) {
            invalid.push({ name: field.name, message: this.t('form.jsonInvalid') });
          }
        }
      }
      if (!field.requiredWhen) continue;
      let required = false;
      try {
        required = field.requiredWhen(this.formData);
      } catch {
        required = false;
      }
      if (!required) continue;
      const key = resolveModelKey(field, this.formData);
      if (!isBlankValue(getFieldValue(this.formData, key))) continue;
      if (invalid.some((item) => item.name === field.name)) continue;
      invalid.push({ name: field.name, message: this.t('form.fieldRequired', field.displayName || field.name) });
    }
    return invalid;
  }

  /** 配置页：保存单对象配置 */
  async handleConfigSave() {
    const invalid = this.validateForm(this.editFields);
    this.fieldErrors = {};
    if (invalid.length) {
      for (const item of invalid) this.fieldErrors[item.name] = item.message;
      this.formError = invalid.map((item) => item.message).join('；');
      return;
    }
    this.formError = '';
    this.submitLoading = true;
    try {
      const res = await this.api.api.client.put(this.typePath, this.formData);
      const body = res.data as { code?: number; message?: string };
      if (body?.code && body.code !== 0) {
        this.formError = body.message || this.t('common.saveFailed');
        return;
      }
      this.message.success(this.t('common.saveSuccess'));
      this.dirty = false;
      await this.loadConfig();
    } catch (error) {
      const resolved = resolveError(error);
      this.applyFieldErrors(resolved.fieldErrors);
      this.formError = resolved.message || this.t('common.saveFailed');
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

  onSearchValueChange(field: DataField, value: unknown) {
    // 外键搜索提交关联键（数字），其它字段保持原值
    this.searchForm[field.name] = normalizeSearchValue(field, value);
  }

  /** 搜索下拉是否为多选 */
  isMultiSelect(field: DataField): boolean {
    return isMultiSearchField(field);
  }

  // ── 选择 ──
  onAllChecked(checked: boolean) {
    if (checked) {
      for (const row of this.displayData) this.checkedIds.add(this.rowId(row));
    } else {
      this.checkedIds.clear();
    }
    this.checkedIds = new Set(this.checkedIds);
  }

  onItemChecked(id: any, checked: boolean) {
    if (checked) this.checkedIds.add(id);
    else this.checkedIds.delete(id);
    this.checkedIds = new Set(this.checkedIds);
    this.allChecked = this.displayData.length > 0 && this.displayData.every((row) => this.checkedIds.has(this.rowId(row)));
  }

  clearSelection() {
    this.checkedIds = new Set<any>();
    this.allChecked = false;
  }

  // ── 单元格 ──
  rowId(row: Record<string, any>): any {
    return rowKeyOf(row, this.entity.primaryKey || 'Id');
  }

  cellValue(row: Record<string, any>, field: DataField): any {
    return getFieldValue(row, field.name);
  }

  // ── 行内启用/停用 ──
  /** 仅实体 Enable 布尔字段在可编辑页面渲染为开关 */
  canToggleEnable(field: DataField): boolean {
    return canToggleEnableField(field, this.canEdit && !this.setting.isReadOnly);
  }

  enableValue(row: Record<string, any>): boolean {
    return boolOf(getFieldValue(row, ENABLE_FIELD_NAME));
  }

  isEnableSaving(row: Record<string, any>): boolean {
    return this.enableSavingIds.has(this.rowId(row));
  }

  /** 只提交主键 + Enable（PUT {type}/{id}），避免整行回写触发乐观并发与必填校验 */
  async onToggleEnable(row: Record<string, any>, field: DataField, next: boolean) {
    const pkName = this.entity.primaryKey || 'Id';
    const pkValue = this.rowId(row);
    if (pkValue === undefined || pkValue === null || this.isEnableSaving(row)) return;
    this.enableSavingIds = new Set(this.enableSavingIds).add(pkValue);
    try {
      await this.api.page.update(this.typePath, buildEnableBody(pkName, pkValue, next), pkValue);
      this.message.success(this.t(next ? 'list.batchEnable' : 'list.batchDisable'));
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.failed'));
      await this.loadData();
    } finally {
      const ids = new Set(this.enableSavingIds);
      ids.delete(pkValue);
      this.enableSavingIds = ids;
    }
  }

  fieldText(field: DataField, row: Record<string, any>): string {
    const value = this.cellValue(row, field);
    if (field.text) return this.replacePlaceholders(field.text, row);
    if (field.valueField) {
      const alt = getFieldValue(row, field.valueField);
      if (alt !== undefined && alt !== null && alt !== '') return formatFieldValue(field, alt, this.i18n.lang());
    }
    return formatFieldValue(field, value, this.i18n.lang());
  }

  statText(field: DataField): string {
    return this.statData ? cellText(field, this.cellValue(this.statData, field), this.i18n.lang()) : '';
  }

  rowClass(row: Record<string, any>): string {
    return rowClassOf(row, this.rowClassField) || '';
  }

  cellCss(field: DataField, row: Record<string, any>): string {
    return cellClass(field, row);
  }

  onFieldLink(field: DataField, row: Record<string, any>, event: Event) {
    if (!field.dataAction || field.dataAction !== 'action' || !field.url) return;
    event.preventDefault();
    const url = this.resolveFieldUrl(field, row);
    this.api.api.client.get(url).then(() => {
      this.message.success(this.t('common.success'));
      void this.loadData();
    }).catch((error) => this.message.error(resolveError(error).message || this.t('common.failed')));
  }

  private resolveFieldUrl(field: DataField, row: Record<string, any>): string {
    const raw = field.url ?? '';
    return raw.replace(/\{([^}]+)\}/g, (match, name: string) => {
      const key = Object.keys(row).find((k) => k.toLowerCase() === name.toLowerCase());
      return key ? encodeURIComponent(String(row[key] ?? '')) : match;
    });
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

  /**
   * 列宽（固定像素）。
   *
   * 声明了列宽区间的列必须交给 `min-width`/`max-width` 由表格按内容撑开，
   * 不能再输出固定 `width`——否则主键/时间/数值列的固定像素会把区间压死。
   *
   * @param field 列表字段
   * @returns 固定宽度样式；有区间或自适应时返回 null
   */
  columnStyleWidth(field: DataField): string | null {
    if (resolveColumnWidthRange(field)) return null;
    const width = this.columnWidthPx(field);
    if (width) return width;
    const role = this.logRoleOf(field);
    if (role === 'conclusion') return '96px';
    if (role === 'detail') return '420px';
    return null;
  }

  /** 列宽区间的最小宽度；未声明的列返回 null，交给原有固定宽度 */
  columnMinWidthPx(field: DataField): string | null {
    const range = resolveColumnWidthRange(field);
    return range ? `${range.min}px` : null;
  }

  /** 列宽区间的最大宽度；超过上限由单元格省略并可悬浮查看全文 */
  columnMaxPx(field: DataField): string | null {
    const range = resolveColumnWidthRange(field);
    return range ? `${range.max}px` : null;
  }

  /**
   * 单元格悬浮全文。
   *
   * 只在声明了区间的列上生效（超长会省略），未声明的列保持原有渲染。
   *
   * @param field 列表字段
   * @param row 行数据
   * @returns 悬浮文本；无需悬浮时 null
   */
  columnTooltip(field: DataField, row: Record<string, any>): string | null {
    if (!resolveColumnWidthRange(field)) return null;
    return this.fieldText(field, row) || null;
  }

  /** 搜索控件分流（外键模糊搜索 / 纯数值隐藏 / 区间 / 用户 / 默认） */
  searchControlOf(field: DataField): SearchControl {
    return resolveSearchControl(field);
  }

  /** 外键映射信息 */
  mapProviderOf(field: DataField) {
    return mapProviderField(field);
  }

  /**
   * 数据源下拉选项。
   *
   * 直接取后端 `dataSource`（{ 值: 标签 }），不依赖 `widgetOf` 推断；提交关联键。
   *
   * @param field 搜索字段
   * @returns 下拉选项
   */
  dataSourceOptions(field: DataField): { value: string; label: string }[] {
    const source = field.dataSource;
    if (!source || typeof source !== 'object') return [];
    return Object.entries(source).map(([value, label]) => ({
      value,
      label: typeof label === 'object' && label
        ? String((label as { text?: unknown; name?: unknown }).text ?? (label as { name?: unknown }).name ?? value)
        : String(label ?? value),
    }));
  }

  /** 日志审计列角色 */
  logRoleOf(field: DataField): LogColumnRole {
    return logColumnRole(field.name);
  }

  /** 日志结论 */
  logConclusionOf(field: DataField, row: Record<string, any>) {
    return logConclusion(this.cellValue(row, field));
  }

  /** 日志结论的说明文字（无法判定成功/失败时退回原值） */
  logText(field: DataField, row: Record<string, any>): string {
    const conclusion = logConclusion(this.cellValue(row, field));
    return conclusion.text || this.fieldText(field, row) || '-';
  }

  /** 是否租户关系页（成员关系从租户列表进入，不进菜单） */
  get isTenantUserPage(): boolean {
    return this.typePath.toLowerCase().replace(/\/+$/, '') === '/admin/tenantuser';
  }

  /** 租户列表行 → 成员管理入口 */
  memberLinkOf(row: Record<string, any>): string | null {
    if (this.typePath.toLowerCase().replace(/\/+$/, '') !== '/admin/tenant') return null;
    const id = Number(this.rowId(row) ?? 0);
    if (!this.possibleMembers(id)) return null;
    return tenantMembersLink(id);
  }

  /** 是否允许进入该租户的成员管理 */
  private possibleMembers(tenantId: number): boolean {
    if (tenantId <= 0) return false;
    return canManageMembers({ tenantId }, this.userService.user()?.isSystemAdmin === true);
  }

  /** 从租户关系页返回租户列表可用的成员入口（工具栏） */
  get membersLink(): string {
    const query = this.route.snapshot.queryParams as Record<string, unknown> | null;
    const id = Number(query?.['tenantId'] ?? 0) || 0;
    return tenantMembersLink(id);
  }

  /** 当前租户关系页的租户编号；非租户关系页返回 0 */
  get manageMembersTenantId(): number {
    if (!this.isTenantUserPage) return 0;
    const query = this.route.snapshot.queryParams as Record<string, unknown> | null;
    return Number(query?.['tenantId'] ?? 0) || 0;
  }

  columnAlign(field: DataField): 'left' | 'center' | 'right' {
    return resolveColumnAlign(field);
  }

  formKeyOf(field: DataField, model: Record<string, any>): string {
    return resolveModelKey(field, model);
  }

  onFormValueChange(field: DataField, value: any) {
    this.formData[this.formKeyOf(field, this.formData)] = coerceFieldValue(field, value);
    this.dirty = true;
    if (this.fieldErrors[field.name]) {
      const next = { ...this.fieldErrors };
      delete next[field.name];
      this.fieldErrors = next;
    }
  }

  // ── 搜索字段 ──
  isKeyword(field: DataField): boolean {
    return isKeywordField(field);
  }

  isRange(field: DataField): boolean {
    return isRangeField(field);
  }

  isUser(field: DataField): boolean {
    return isUserField(field);
  }

  onKeywordInput(field: DataField, event: Event) {
    this.searchForm[field.name] = (event.target as HTMLInputElement).value;
  }

  onKeywordEnter(event: Event) {
    // 阻止表单默认提交，统一走 handleSearch，避免回车触发两次查询
    event.preventDefault();
    this.handleSearch();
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
      displayName: this.t('form.fieldStopped', field.displayName || field.name),
      itemType: field.itemType,
      typeName: field.typeName,
    };
  }

  // ── 新增/编辑/详情 ──
  handleAdd() {
    this.isEdit = false;
    // 新增表单用查询参数预填（只填真实存在且可写的字段），不污染编辑态
    this.formData = { ...this.addQueryDefaults };
    this.formError = '';
    this.fieldErrors = {};
    this.dirty = false;
    this.formGroups = this.groupFields(this.addFields);
    this.formVisible = true;
    this.syncAiContext();
  }

  handleEdit(row: Record<string, any>) {
    this.isEdit = true;
    this.formData = { ...row };
    this.formError = '';
    this.fieldErrors = {};
    this.dirty = false;
    this.formGroups = this.groupFields(this.editFields);
    this.formVisible = true;
    this.syncAiContext();
  }

  closeForm() {
    if (this.dirty) {
      this.unsavedVisible = true;
      return;
    }
    this.formVisible = false;
    this.syncAiContext();
  }

  discardAndClose() {
    this.unsavedVisible = false;
    this.formVisible = false;
    this.dirty = false;
    this.fieldErrors = {};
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

  detailText(field: DataField): string {
    return cellText(field, this.cellValue(this.detailData, field), this.i18n.lang());
  }

  detailKind(field: DataField): string {
    const itemType = (field.itemType ?? '').toLowerCase();
    if (itemType.includes('markdown')) return 'markdown';
    if (itemType.includes('html')) return 'html';
    if (itemType.includes('image')) return 'image';
    if (itemType === 'json') return 'json';
    return 'text';
  }

  detailJson(field: DataField): string {
    return formatJsonText(this.cellValue(this.detailData, field));
  }

  detailHtml(field: DataField): string {
    const raw = String(this.cellValue(this.detailData, field) ?? '');
    const html = this.detailKind(field) === 'markdown' ? renderMarkdown(raw) : raw;
    return sanitizeHtml(html);
  }

  detailImage(field: DataField): string {
    const value = String(this.cellValue(this.detailData, field) ?? '');
    if (!value) return '';
    if (/^(data:|https?:|\/)/i.test(value)) return value;
    return `/Cube/Image?id=${encodeURIComponent(value)}`;
  }

  onRowDblclick(row: Record<string, any>) {
    if (this.setting.enableTableDoubleClick === false) return;
    if (this.canEdit) this.handleEdit(row);
    else this.handleDetail(row);
  }

  async handleFormSubmit() {
    const invalid = this.validateForm(this.formFields);
    this.fieldErrors = {};
    if (invalid.length) {
      for (const item of invalid) this.fieldErrors[item.name] = item.message;
      this.formError = invalid.map((item) => item.message).join('；');
      return;
    }
    this.formError = '';
    this.submitLoading = true;
    try {
      if (this.isEdit) await this.api.page.update(this.typePath, this.formData);
      else await this.api.page.add(this.typePath, this.formData);
      this.message.success(this.t(this.isEdit ? 'list.editSuccess' : 'list.addSuccess'));
      this.formVisible = false;
      this.dirty = false;
      this.syncAiContext();
      await this.loadData();
    } catch (error) {
      const resolved = resolveError(error);
      this.applyFieldErrors(resolved.fieldErrors);
      this.formError = resolved.message || this.t('common.failed');
    } finally {
      this.submitLoading = false;
    }
  }

  private applyFieldErrors(errors: { field: string; message: string }[]) {
    if (!errors.length) return;
    const next: Record<string, string> = {};
    for (const item of errors) {
      const hit = this.formFields.find((field) => field.name.toLowerCase() === (item.field ?? '').toLowerCase());
      next[hit?.name ?? item.field] = item.message;
    }
    this.fieldErrors = next;
  }

  async handleDelete(row: Record<string, any>) {
    try {
      await this.api.page.remove(this.typePath, this.rowId(row));
      this.message.success(this.t('list.deleteSuccess'));
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.deleteFailed'));
    }
  }

  async handleRestore(row: Record<string, any>) {
    try {
      await this.api.page.restore(this.typePath, this.rowId(row));
      this.message.success(this.t('list.restoreSuccess'));
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('list.restoreFailed'));
    }
  }

  async handleBatchDelete() {
    if (!this.checkedIds.size) return;
    try {
      await this.api.page.deleteSelect(this.typePath, Array.from(this.checkedIds));
      this.message.success(this.t('list.batchDeleteSuccess'));
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('list.batchDeleteFailed'));
    }
  }

  /** 从高级菜单发起删除选中：先确认再复用批量删除 */
  confirmBatchDeleteFromMenu() {
    if (!this.checkedIds.size) return;
    if (typeof window !== 'undefined' && !window.confirm(this.t('list.deleteSelectedConfirm'))) return;
    void this.handleBatchDelete();
  }

  /** 批量启用/停用：POST {type}/enableSelect|disableSelect，主键放 keys；结果提示后清空勾选并刷新 */
  async handleBatchEnable(enable: boolean) {
    if (!this.checkedIds.size || this.batchEnableLoading) return;
    const keys = Array.from(this.checkedIds).join(',');
    this.batchEnableLoading = true;
    try {
      const res = await this.api.api.client.post<{ message?: string }>(
        `${this.typePath}/${enable ? 'enableSelect' : 'disableSelect'}`,
        {},
        { params: { keys } },
      );
      this.message.success(res.data?.message || this.t(enable ? 'list.batchEnableSuccess' : 'list.batchDisableSuccess'));
      this.clearSelection();
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.failed'));
    } finally {
      this.batchEnableLoading = false;
    }
  }

  isDeleted(row: Record<string, any>): boolean {
    if (!this.softDeleteField) return false;
    const value = getFieldValue(row, this.softDeleteField);
    return value === true || value === 1 || value === '1' || value === 'True' || value === 'true';
  }

  /** 角色列表 → 权限树入口 */
  openPermission(row: Record<string, any>) {
    const id = this.rowId(row);
    if (id !== undefined && id !== null) void this.router.navigate(['/admin/role', id, 'permission']);
  }

  /** 用户列表 → 角色分配入口 */
  openUserRoles(row: Record<string, any>) {
    const id = this.rowId(row);
    if (id !== undefined && id !== null) void this.router.navigate(['/admin/user', id, 'roles']);
  }

  // ── 删除全部 ──
  openDeleteAll() {
    const params = this.searchParams();
    const keys = Object.keys(params);
    if (!keys.length) {
      this.message.warning(this.t('list.deleteAllNoCondition'));
      return;
    }
    this.deleteAllConditionText = keys.map((key) => `${key}=${String(params[key])}`).join('，');
    this.deleteAllMessage = this.t('list.deleteAllConfirm');
    this.deleteAllVisible = true;
  }

  async confirmDeleteAll() {
    const params = this.searchParams();
    this.deletingAll = true;
    try {
      await this.api.page.deleteAll(this.typePath, params);
      this.message.success(this.t('list.deletedMatched'));
      this.deleteAllVisible = false;
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.deleteFailed'));
    } finally {
      this.deletingAll = false;
    }
  }

  // ── 自定义工具栏 ──
  runToolbar(item: ToolbarItem) {
    if (item.requiresSelection && !this.checkedIds.size) {
      this.message.warning(this.t('list.selectFirst'));
      return;
    }
    if (item.confirm && !window.confirm(item.confirm)) return;
    if (item.kind === 'link') {
      const params = this.searchParams();
      const query = item.appendQuery ? new URLSearchParams(params as Record<string, string>).toString() : '';
      const url = (item.url ?? '') + (query ? (item.url?.includes('?') ? '&' : '?') + query : '');
      if (!url) return;
      if (item.target === '_blank' || /^(https?:)?\/\//i.test(url)) window.open(url, '_blank', 'noopener');
      else void this.router.navigateByUrl(url);
      return;
    }
    if (item.kind === 'upload') {
      const input = document.createElement('input');
      input.type = 'file';
      if (item.accept) input.accept = item.accept;
      input.onchange = () => {
        const file = input.files?.[0];
        if (file) void this.uploadToolbar(item, file);
      };
      input.click();
      return;
    }
    void this.requestToolbar(item);
  }

  private toolbarParams(item: ToolbarItem): Record<string, unknown> {
    const params: Record<string, unknown> = {};
    for (const key of item.include ?? []) {
      if (key === 'keys') params['keys'] = Array.from(this.checkedIds).join(',');
      else {
        const value = this.searchForm[key];
        if (value !== undefined && value !== null && value !== '') params[key] = value;
      }
    }
    return params;
  }

  private async requestToolbar(item: ToolbarItem) {
    const action = item.action || item.name;
    const url = `${this.typePath}/${action}`;
    const method = (item.method ?? 'GET').toUpperCase();
    try {
      if (method === 'POST') await this.api.api.client.post(url, this.toolbarParams(item));
      else await this.api.api.client.get(url, { params: this.toolbarParams(item) });
      this.message.success(this.t('common.success'));
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('common.failed'));
    }
  }

  private async uploadToolbar(item: ToolbarItem, file: File) {
    const action = item.action || item.name;
    const url = `${this.typePath}/${action}`;
    const form = new FormData();
    form.append('file', file);
    try {
      await this.api.api.client.post(url, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        params: this.toolbarParams(item),
      });
      this.message.success(this.t('list.uploadSuccess'));
      await this.loadData();
    } catch (error) {
      this.message.error(resolveError(error).message || this.t('list.uploadFailed'));
    }
  }

  // ── 导入导出 ──
  /** 生成当前列表的限时分享链接 */
  async openShare() {
    if (this.isShared || this.shareLoading) return;
    this.shareVisible = true;
    this.shareLoading = true;
    this.shareError = '';
    this.shareResult = null;
    try {
      const res = await this.api.api.client.get<unknown>(`/api${this.typePath}/share`, {
        params: this.searchParams(),
      });
      const body = res.data as { data?: unknown };
      const result = readSharePayload(body, typeof window !== 'undefined' ? window.location.origin : '');
      if (!result) throw new Error(this.t('list.shareFailed'));
      this.shareResult = result;
    } catch (error) {
      this.shareError = resolveError(error).message || this.t('list.shareFailed');
    } finally {
      this.shareLoading = false;
    }
  }

  closeShare() {
    this.shareVisible = false;
    this.shareError = '';
  }

  /** 复制分享链接到剪贴板 */
  async copyShare() {
    const url = this.shareResult?.url;
    if (!url) return;
    const copied = await this.copyText(url);
    if (copied) this.message.success(this.t('list.shareCopied'));
    else this.message.error(this.t('list.shareCopyFailed'));
  }

  /** 复制文本到剪贴板：无剪贴板权限时退回 execCommand */
  private async copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* 继续尝试兼容方式 */
    }
    if (typeof document === 'undefined') return false;
    const input = document.createElement('textarea');
    input.value = text;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    try {
      return document.execCommand('copy');
    } finally {
      input.remove();
    }
  }

  /** 开发模式：复制当前页面的扩展骨架 */
  async copyPagePreset() {
    const copied = await this.copyText(buildPagePresetSnippet(this.typePath));
    if (copied) this.message.success(this.t('list.presetCopied'));
    else this.message.error(this.t('list.presetCopyFailed'));
  }

  /** 撤销当前用户生成分享凭据 */
  async revokeShare() {
    const token = this.shareResult?.token;
    if (!token || this.shareRevoking) return;
    this.shareRevoking = true;
    try {
      await this.api.api.client.post(`/api${this.typePath}/share/revoke`, { token });
      this.shareVisible = false;
      this.shareResult = null;
      this.message.success(this.t('list.shareRevoked'));
    } catch (error) {
      this.shareError = resolveError(error).message || this.t('list.shareFailed');
    } finally {
      this.shareRevoking = false;
    }
  }

  /** 从高级菜单打开文件选择框（模板引用在嵌入视图外，用 ViewChild 访问） */
  openImportPicker() {
    this.importInput?.nativeElement.click();
  }

  handleExport(format: string) {
    const params = this.searchParams();
    // 共享包 buildExportUrl 只拼 {type}/export，实体导出端点在 /api 前缀下；
    // 同时折叠 //Admin/User 这类协议相对地址，避免被解析成主机名
    const base = this.api.api.client.defaults?.baseURL ?? '';
    let url = resolveRequestUrl(base, `${this.typePath}/export`).replace(/^\/\//, '/');
    const query = new URLSearchParams(params as Record<string, string>).toString();
    if (query) url += `?format=${encodeURIComponent(format)}&${query}`;
    else url += `?format=${encodeURIComponent(format)}`;
    window.open(url, '_blank');
  }

  async onImportFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const ext = (file.name.slice(file.name.lastIndexOf('.')) || '').toLowerCase();
    if (!IMPORT_ACCEPT.includes(ext)) {
      this.message.error(this.t('import.unsupportedType', ext || this.t('common.unknown'), this.importAcceptText));
      return;
    }
    this.importing = true;
    try {
      const res = await this.api.page.importFile(this.typePath, file);
      const result = normalizeImportResult(res);
      this.importResult = result;
      this.importResultVisible = true;
      if (!result.failedAll && !result.failed && !result.invalid) {
        this.message.success(this.t('import.successRows', result.success));
        await this.loadData();
      } else {
        this.message.warning(this.t('import.summary', result.success, result.invalid, result.failed));
        if (result.success) await this.loadData();
      }
    } catch (error) {
      const response = (error as { response?: unknown })?.response;
      this.importResult = normalizeImportResult(response ?? { code: 1, message: resolveError(error).message });
      this.importResultVisible = true;
      if (this.importResult.success) await this.loadData();
      this.message.error(resolveError(error).message || this.t('import.failedAction'));
    } finally {
      this.importing = false;
    }
  }

  /** 下载失败行 CSV（行号,来源,原因；前端 Blob 生成） */
  downloadImportErrors() {
    const errors = this.importResult?.errors ?? [];
    if (!errors.length) return;
    const blob = new Blob(['\uFEFF' + toImportErrorCsv(errors, this.i18n.lang())], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'import-errors.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  // ── 开发操作 ──
  handleDevelop(act: string, label: string) {
    const danger = act === 'Clear';
    const confirmed = window.confirm(danger
      ? this.t('list.actionClearConfirm')
       : this.t('list.actionConfirm', label));
    if (!confirmed) return;
    if (act === 'BackupAndExport') {
      void this.requestDevelopBlob(act).then((blob) => {
        const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
        const entity = this.typePath.split('/').filter(Boolean).pop() || 'backup';
        saveBlob(blob, `${entity}_${stamp}.gz`);
        this.message.success(this.t('list.backupDownloaded'));
      }).catch((error) => this.message.error(resolveError(error).message || this.t('common.failed')));
      return;
    }
    void this.requestDevelop(act).then((res) => {
      this.message.success((res.data as { message?: string })?.message || this.t('common.success'));
      if (act === 'Restore' || act === 'Clear') void this.loadData();
    }).catch((error) => this.message.error(resolveError(error).message || this.t('common.failed')));
  }

  /**
   * 调用开发操作端点。
   *
   * 最新 NewLife.Cube 的程序集把 `[HttpGet("Develop")]` 叠加到控制器级
   * `[action]` 路由后实际地址是 `.../Develop/Develop`；先试文档约定路径，
   * 仅在服务端回“数据[Develop]不存在”时兼容双段路径。
   */
  private async requestDevelop(act: string) {
    try {
      return await this.api.api.client.get(`${this.typePath}/Develop`, { params: { act } });
    } catch (error) {
      const message = resolveError(error).message || '';
      if (!/不存在|does not exist/i.test(message)) throw error;
      return await this.api.api.client.get(`${this.typePath}/Develop/Develop`, { params: { act } });
    }
  }

  /**
   * 下载开发备份流；兼容双段 Develop 路由与 JSON 错误响应。
   *
   * @param act Develop 动作
   * @returns 备份文件 Blob
   */
  private async requestDevelopBlob(act: string): Promise<Blob> {
    const fetchBlob = async (url: string): Promise<Blob> => {
      const res = await this.api.api.client.get(url, { params: { act }, responseType: 'blob' });
      const blob = blobOf(res);
      if (!blob) throw new Error(this.t('common.failed'));
      if (/json/i.test(blob.type)) {
        const text = await blob.text();
        let body: { code?: number; message?: string } | null = null;
        try {
          body = JSON.parse(text) as { code?: number; message?: string };
        } catch {
          /* 非 JSON，按二进制处理 */
        }
        if (body && typeof body.code === 'number' && body.code !== 0) {
          throw Object.assign(new Error(body.message || this.t('common.failed')), {
            response: { data: body, status: 200 },
          });
        }
      }
      return blob;
    };
    try {
      return await fetchBlob(`${this.typePath}/Develop`);
    } catch (error) {
      const message = resolveError(error).message || '';
      if (!/不存在|does not exist/i.test(message)) throw error;
      return await fetchBlob(`${this.typePath}/Develop/Develop`);
    }
  }

  // ── 图表 ──
  toggleView() {
    if (!this.chartAvailable) return;
    this.viewMode = toggleListView(this.viewMode);
    if (this.viewMode === 'table') this.disposeCharts();
  }

  async loadChartData() {
    if (this.isShared) {
      this.chartList = [];
      this.chartAvailable = false;
      this.chartsInitialized = false;
      if (this.viewMode === 'chart') this.viewMode = 'table';
      return;
    }
    try {
      const res = await this.api.page.getChartData(this.typePath);
      // 探测：无数据不显示图表按钮，避免每个列表多一个空入口
      this.chartList = toChartOptions(res.data);
      this.chartAvailable = this.chartList.length > 0;
      this.chartsInitialized = false;
      if (!this.chartAvailable && this.viewMode === 'chart') this.viewMode = 'table';
    } catch {
      this.chartList = [];
      this.chartAvailable = false;
    }
  }

  private async initCharts() {
    this.disposeCharts();
    // 含地图图表时先注册离线中国地图（GeoJSON 随包发布，不访问在线地图服务）
    if (containsMapChart(this.chartList)) await this.ensureChinaMap();

    this.chartContainers.forEach((ref, idx) => {
      const option = this.chartList[idx];
      if (!option) return;
      const instance = echarts.init(ref.nativeElement);
      const normalized = withChinaGeo(normalizeMapOption(option));
      instance.setOption(asEchartsOption(normalized));
      this.chartInstances.push(instance);
    });
  }

  /** 注册中国地图；失败时地图系列退化为空图，不影响其它图表 */
  private async ensureChinaMap(): Promise<void> {
    if (this.mapReady) return;
    try {
      const module = (await import('../../data/china.json')) as { default?: unknown };
      const geo = module.default ?? module;
      echarts.registerMap(CHINA_MAP_NAME, geo as Parameters<typeof echarts.registerMap>[1]);
      this.mapReady = true;
    } catch {
      this.mapReady = false;
    }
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
      query: this.searchParams(),
    });
  }

  /** 供模板调试：当前是否关键字搜索 */
  get primaryKey(): string {
    return this.entity.primaryKey || 'Id';
  }
}
