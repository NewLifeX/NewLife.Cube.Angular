import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild,
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTimePickerModule } from 'ng-zorro-antd/time-picker';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import type { ApiResponse, AreaOption, DataField, TimeSpanParts, TimeSpanUnit } from '@newlifex/cube';
import {
  createAreaCascade,
  joinTimeSpan,
  resolveWidget,
  splitTimeSpan,
  timeSpanUnitOfDescription,
} from '@newlifex/cube';
import { ApiService } from '../services/api.service';
import { I18nService } from '../services/i18n.service';
import { renderMarkdown } from '../utils/markdown';
import { resolveError } from '../utils/http';
import { formatDateTime } from '../utils/format';
import { attachmentUrl, dictionaryText, multiText, widgetOf } from '../utils/table';
import { FILE_ACCEPT, IMAGE_ACCEPT, sanitizeHtml, validateUpload } from '../utils/sanitize';
import { compactJsonText, formatJsonText, isValidJsonText } from '../utils/json';
import { TranslatePipe } from '../utils/translate.pipe';
import { CronEditorComponent } from './cron-editor.component';

interface SelectOption {
  value: string;
  label: string;
}

/** 解析值集选项：兼容 { 类型名: [{Label,Value}] }、{ 编码: {value:label} } 与已展开数组 */
function parseLovOptions(raw: unknown, keys: string[]): SelectOption[] {
  let source: unknown = raw;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const map = raw as Record<string, unknown>;
    source = keys.map((key) => map[key]).find((item) => item !== undefined) ?? Object.values(map)[0];
  }
  // /Admin/Lov/Meta 形状：{ meta: [{ options: [...] }] }
  if (source && typeof source === 'object' && !Array.isArray(source)) {
    const options = (source as { options?: unknown }).options;
    if (options !== undefined) source = options;
  }
  if (Array.isArray(source)) {
    return source
      .map((item) => {
        const row = (item ?? {}) as Record<string, unknown>;
        const value = row['value'] ?? row['Value'] ?? row['id'] ?? row['Id'];
        const label = row['label'] ?? row['Label'] ?? row['text'] ?? row['Text'] ?? row['name'] ?? row['Name'];
        return { value: String(value ?? ''), label: String(label ?? value ?? '') };
      })
      .filter((item) => item.value !== '');
  }
  if (source && typeof source === 'object') {
    return Object.entries(source as Record<string, unknown>).map(([value, label]) => ({
      value,
      label: typeof label === 'object' && label
        ? String((label as { text?: unknown; name?: unknown }).text ?? (label as { name?: unknown }).name ?? value)
        : String(label),
    }));
  }
  return [];
}

/** 常用图标名（图标字段选择器） */
const ICON_CHOICES = [
  'user', 'team', 'setting', 'home', 'dashboard', 'appstore', 'menu', 'table', 'file', 'folder',
  'database', 'cloud', 'shop', 'shopping', 'wallet', 'pay-circle', 'fund', 'pie-chart', 'schedule',
  'calendar', 'clock-circle', 'bell', 'message', 'mail', 'mobile', 'notification', 'safety-certificate',
  'lock', 'unlock', 'key', 'link', 'global', 'star', 'heart', 'gift', 'trophy', 'thunderbolt',
  'robot', 'picture', 'play-circle', 'sound', 'tag', 'project', 'experiment', 'compass', 'qrcode', 'scan',
];

/**
 * 字段渲染组件（Angular + ng-zorro 皮肤）。
 *
 * 控件类型一律由共享规则引擎 `resolveWidget` 决定；本组件只把抽象 widget 映射到
 * ng-zorro 控件，并补齐皮肤职责：搜索模式布尔单选、数据源/Lov 选项、图标选择、
 * 颜色预设、富文本/Markdown/Json 编辑与预览、附件上传/预览/下载。
 */
@Component({
  selector: 'app-field-input',
  standalone: true,
  imports: [
    FormsModule,
    CdkTextareaAutosize,
    NzButtonModule,
    NzDatePickerModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzRadioModule,
    NzSelectModule,
    NzSwitchModule,
    NzTimePickerModule,
    NzTooltipModule,
    CronEditorComponent,
    TranslatePipe,
  ],
  template: `
    @if (mode !== 'search' && field.readOnly) {
      <span class="readonly-value">{{ readonlyText }}</span>
    } @else if (isCron) {
      <app-cron-editor [value]="value" (valueChange)="valueChange.emit($event)"></app-cron-editor>
    } @else if (mode === 'search' && isBoolean) {
      <nz-radio-group [ngModel]="value ?? ''" (ngModelChange)="valueChange.emit($event)" nzButtonStyle="solid" nzSize="small" style="width: 100%">
        <label nz-radio-button nzValue="">{{ 'common.all' | t }}</label>
        <label nz-radio-button nzValue="true">{{ 'common.yes' | t }}</label>
        <label nz-radio-button nzValue="false">{{ 'common.no' | t }}</label>
      </nz-radio-group>
    } @else if (isSelect) {
      <nz-select
        [ngModel]="selectValue"
        (ngModelChange)="onSelectChange($event)"
        [nzMode]="isMulti ? 'multiple' : 'default'"
        [nzPlaceHolder]="('common.selectPrefix' | t) + label"
        nzAllowClear
        nzShowSearch
        style="width: 100%">
        @for (opt of options; track opt.value) {
          <nz-option [nzValue]="opt.value" [nzLabel]="opt.label"></nz-option>
        }
      </nz-select>
    } @else {
      @switch (widgetType) {
        @case ('area') {
          <div class="field-area">
            @for (levelOptions of areaOptions; track $index; let level = $index) {
              <nz-select
                [ngModel]="areaPath[level] ?? null"
                (ngModelChange)="onAreaChange(level, $event)"
                [nzPlaceHolder]="level === 0 ? ('form.selectProvince' | t) : ('form.selectChild' | t)"
                nzAllowClear
                style="width: 100%; margin-bottom: 4px">
                @for (opt of levelOptions; track opt.id) {
                  <nz-option [nzValue]="opt.id" [nzLabel]="opt.name"></nz-option>
                }
              </nz-select>
            }
          </div>
        }
        @case ('timeSpan') {
          <div class="field-timespan">
            @for (part of spanPartsList; track part.key) {
              <nz-input-number
                [ngModel]="part.value ?? null"
                (ngModelChange)="onSpanChange(part.key, $event)"
                [nzMin]="0"
                [nzMax]="part.max"
                [nzStep]="part.step"
                [nzPlaceHolder]="part.hint"
                style="width: 88px"></nz-input-number>
            }
          </div>
        }
        @case ('switch') {
          <nz-switch [ngModel]="!!value" (ngModelChange)="valueChange.emit($event)"></nz-switch>
        }
        @case ('checkbox') {
          <nz-switch [ngModel]="!!value" (ngModelChange)="valueChange.emit($event)"></nz-switch>
        }
        @case ('number') {
          <nz-input-number [ngModel]="value ?? null" (ngModelChange)="valueChange.emit($event)"
            [nzPlaceHolder]="('common.enterPrefix' | t) + label" [nzStep]="step" style="width: 100%"></nz-input-number>
        }
        @case ('mapInput') {
          <nz-input-number [ngModel]="value ?? null" (ngModelChange)="valueChange.emit($event)"
            [nzPlaceHolder]="('common.enterPrefix' | t) + label" style="width: 100%"></nz-input-number>
        }
        @case ('date') {
          <nz-date-picker [ngModel]="dateValue" (ngModelChange)="valueChange.emit($event)"
            [nzPlaceHolder]="('common.selectPrefix' | t) + label" style="width: 100%"></nz-date-picker>
        }
        @case ('datetime') {
          <nz-date-picker [ngModel]="dateValue" (ngModelChange)="valueChange.emit($event)"
            nzShowTime [nzPlaceHolder]="('common.selectPrefix' | t) + label" style="width: 100%"></nz-date-picker>
        }
        @case ('time') {
          <nz-time-picker [ngModel]="dateValue" (ngModelChange)="valueChange.emit($event)"
            [nzPlaceHolder]="('common.selectPrefix' | t) + label" style="width: 100%"></nz-time-picker>
        }
        @case ('textarea') {
          <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="3" [ngModel]="value" (ngModelChange)="valueChange.emit($event)"
            [placeholder]="('common.enterPrefix' | t) + label"></textarea>
        }
        @case ('html') {
          <div class="rich-editor">
            <div class="rich-toolbar">
              <button nz-button nzSize="small" type="button" (click)="showPreview = !showPreview">
                {{ showPreview ? ('common.edit' | t) : ('form.preview' | t) }}
              </button>
              <span class="muted">{{ 'form.htmlHint' | t }}</span>
            </div>
            @if (showPreview) {
              <div class="rich-preview" [innerHTML]="safeHtml"></div>
            } @else {
              <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="5" [ngModel]="value" (ngModelChange)="onHtmlChange($event)"
                [placeholder]="('common.enterPrefix' | t) + label"></textarea>
            }
          </div>
        }
        @case ('markdown') {
          <div class="rich-editor">
            <div class="rich-toolbar">
              <button nz-button nzSize="small" type="button" (click)="showPreview = !showPreview">
                {{ showPreview ? ('common.edit' | t) : ('form.preview' | t) }}
              </button>
              <span class="muted">{{ 'form.markdownHint' | t }}</span>
            </div>
            @if (showPreview) {
              <div class="rich-preview ai-md" [innerHTML]="safeHtml"></div>
            } @else {
              <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="6" [ngModel]="value" (ngModelChange)="onMarkdownChange($event)"
                [placeholder]="('common.enterPrefix' | t) + label"></textarea>
            }
          </div>
        }
        @case ('json') {
          <div class="json-editor">
            <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="6" [ngModel]="value" (ngModelChange)="onJsonChange($event)"
              [placeholder]="('common.enterPrefix' | t) + label" style="font-family: var(--font-mono)"></textarea>
            <div class="json-actions">
              <button nz-button nzSize="small" type="button" (click)="formatJson()">{{ 'form.formatJson' | t }}</button>
              <button nz-button nzSize="small" type="button" (click)="compactJson()">{{ 'form.compactJson' | t }}</button>
              @if (jsonError) {
                <span class="field-error">{{ jsonError }}</span>
              }
            </div>
          </div>
        }
        @case ('code') {
          <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="8" [ngModel]="value" (ngModelChange)="valueChange.emit($event)"
            [placeholder]="('common.enterPrefix' | t) + label" style="font-family: var(--font-mono)"></textarea>
        }
        @case ('password') {
          <input nz-input type="password" [ngModel]="value" (ngModelChange)="valueChange.emit($event)"
            [placeholder]="('common.enterPrefix' | t) + label" autocomplete="new-password" />
        }
        @case ('color') {
          <div class="field-color">
            <span class="field-color__dot" [style.background]="value || '#000000'"></span>
            <input nz-input [ngModel]="value" (ngModelChange)="valueChange.emit($event)"
              [placeholder]="'form.colorPlaceholder' | t" />
          </div>
          <div class="color-presets">
            @for (color of colorPresets; track color) {
              <button type="button" class="color-swatch" [style.background]="color" [title]="color" (click)="valueChange.emit(color)"></button>
            }
          </div>
        }
        @case ('icon') {
          <div class="field-icon">
            <span nz-icon [nzType]="value || 'appstore'" class="icon-preview"></span>
            <nz-select [ngModel]="value" (ngModelChange)="valueChange.emit($event)" nzShowSearch nzAllowClear [nzPlaceHolder]="'form.selectIcon' | t" style="width: 100%">
              @for (icon of iconChoices; track icon) {
                <nz-option [nzValue]="icon" [nzLabel]="icon"></nz-option>
              }
            </nz-select>
          </div>
        }
        @case ('image') {
          <div class="field-attach">
            @if (value) {
              <img class="image-preview" [src]="imageUrl" [alt]="label" />
              <div class="attach-actions">
                <a nz-button nzSize="small" type="button" [href]="imageUrl" target="_blank" rel="noopener noreferrer">{{ 'form.preview' | t }}</a>
                <a nz-button nzSize="small" type="button" [href]="imageUrl" [download]="fileName">{{ 'common.download' | t }}</a>
                <button nz-button nzSize="small" type="button" nzDanger (click)="valueChange.emit('')">{{ 'form.remove' | t }}</button>
              </div>
            } @else {
              <span class="muted">{{ 'form.noImage' | t }}</span>
            }
            <button nz-button nzSize="small" type="button" [nzLoading]="uploading" (click)="pickFile('image')">{{ 'form.uploadImage' | t }}</button>
          </div>
        }
        @case ('file') {
          <div class="field-attach">
            @if (value) {
              <span class="file-name"><span nz-icon nzType="paper-clip"></span>{{ fileName || value }}</span>
              <div class="attach-actions">
                <a nz-button nzSize="small" type="button" [href]="fileUrl" target="_blank" rel="noopener noreferrer">{{ 'form.preview' | t }}</a>
                <a nz-button nzSize="small" type="button" [href]="fileUrl" [download]="fileName">{{ 'common.download' | t }}</a>
                <button nz-button nzSize="small" type="button" nzDanger (click)="valueChange.emit('')">{{ 'form.remove' | t }}</button>
              </div>
            } @else {
              <span class="muted">{{ 'form.noFile' | t }}</span>
            }
            <button nz-button nzSize="small" type="button" [nzLoading]="uploading" (click)="pickFile('file')">{{ 'form.uploadFile' | t }}</button>
          </div>
        }
        @case ('readonly') {
          <span class="readonly-value">{{ readonlyText }}</span>
        }
        @default {
          <input nz-input [ngModel]="value" (ngModelChange)="valueChange.emit($event)"
            [type]="inputType" [placeholder]="('common.enterPrefix' | t) + label" [attr.maxlength]="maxLength" />
        }
      }
    }

    <input #fileInput type="file" class="hidden-file" style="display: none" [accept]="uploadAccept" (change)="onFileSelected($event)" />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .field-timespan { display: flex; gap: 6px; }
      .field-color { display: flex; align-items: center; gap: 8px; }
      .field-color__dot { width: 14px; height: 14px; border-radius: 3px; border: 1px solid rgba(0, 0, 0, 0.24); }
      .color-presets { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
      .color-swatch { width: 18px; height: 18px; border-radius: 3px; border: 1px solid var(--border-strong); cursor: pointer; padding: 0; }
      .field-icon { display: flex; align-items: center; gap: 8px; }
      .icon-preview { font-size: 18px; color: var(--brand); }
      .field-attach { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
      .image-preview { width: 72px; height: 72px; object-fit: cover; border-radius: var(--radius); border: 1px solid var(--border); }
      .attach-actions { display: flex; gap: 4px; }
      .file-name { display: inline-flex; align-items: center; gap: 4px; }
      .readonly-value { color: var(--text-2); }
      .rich-toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
      .rich-preview { min-height: 80px; padding: 8px; border: 1px dashed var(--border); border-radius: var(--radius); background: var(--bg-fill-2); }
      .json-actions { display: flex; align-items: center; gap: 8px; margin-top: 4px; }
      .field-error { color: var(--danger); font-size: var(--fs-caption); }
      .hidden-file { display: none; }
    `,
  ],
})
export class FieldInputComponent implements OnChanges {
  @ViewChild('fileInput') fileInput?: ElementRef<HTMLInputElement>;

  @Input() field!: DataField;
  @Input() value: any;
  /** search=搜索区（布尔渲染为全部/是/否单选） */
  @Input() mode: 'form' | 'search' = 'form';
  /** 实体路径（附件上传用，如 /Admin/User） */
  @Input() typePath = '';
  /** 主记录主键（附件上传用，0 表示新增） */
  @Input() recordId: number | string = 0;
  @Output() valueChange = new EventEmitter<any>();

  showPreview = false;
  jsonError = '';
  uploading = false;
  options: SelectOption[] = [];
  iconChoices = ICON_CHOICES;
  colorPresets = ['#1677ff', '#52c41a', '#faad14', '#ff4d4f', '#722ed1', '#13c2c2', '#eb2f96', '#8c8c8c', '#000000', '#ffffff'];

  private uploadKind: 'image' | 'file' = 'file';
  private pendingInput: HTMLInputElement | null = null;
  private lovLoaded = false;

  constructor(
    private readonly apiService: ApiService,
    private readonly sanitizer: DomSanitizer,
    private readonly message: NzMessageService,
    private readonly i18n: I18nService,
  ) {}

  get mapping() {
    return resolveWidget(this.field);
  }

  get widgetType(): string {
    return this.mapping.widget;
  }

  get label(): string {
    return this.field?.displayName || this.field?.name || '';
  }

  get isBoolean(): boolean {
    return widgetOf(this.field) === 'switch' || widgetOf(this.field) === 'checkbox';
  }

  /** Cron 字段（itemType=cron）使用专用编辑器，不得退化为纯文本框 */
  get isCron(): boolean {
    return (this.field?.itemType ?? '').trim().toLowerCase() === 'cron';
  }

  get isMulti(): boolean {
    return this.widgetType === 'lovMulti' || !!this.mapping.props?.['multiple'];
  }

  /** 下拉类控件（select / lov / lovMulti / mapSelect）统一走同一个 nz-select */
  get isSelect(): boolean {
    return ['select', 'lov', 'lovMulti', 'mapSelect'].includes(this.widgetType);
  }

  get inputType(): string {
    switch (this.widgetType) {
      case 'email':
        return 'email';
      case 'phone':
        return 'tel';
      case 'url':
        return 'url';
      default:
        return 'text';
    }
  }

  get maxLength(): number | null {
    const length = Number(this.field?.length ?? 0);
    return length > 0 ? length : null;
  }

  get step(): number {
    return this.field?.scale && this.field.scale > 0 ? Number(`0.${'0'.repeat(this.field.scale - 1)}1`) : 1;
  }

  get readonlyText(): string {
    if (this.isBoolean) return this.value ? this.i18n.t('common.yes') : this.i18n.t('common.no');
    if (this.field?.dataSource) return dictionaryText(this.field, this.value);
    return this.value == null ? '-' : String(this.value);
  }

  get safeHtml(): SafeHtml | null {
    const raw = this.widgetType === 'markdown' ? renderMarkdown(String(this.value ?? '')) : String(this.value ?? '');
    return this.sanitizer.bypassSecurityTrustHtml(sanitizeHtml(raw));
  }

  get uploadAccept(): string {
    return (this.uploadKind === 'image' ? IMAGE_ACCEPT : FILE_ACCEPT).join(',');
  }

  get imageUrl(): string {
    return attachmentUrl(this.value, 'image');
  }

  get fileUrl(): string {
    return attachmentUrl(this.value, 'file');
  }

  get fileName(): string {
    const text = String(this.value ?? '');
    if (!text) return '';
    if (/^\d+$/.test(text)) return this.i18n.t('form.attachment', text);
    const clean = text.split('?')[0].replace(/\\/g, '/');
    return clean.slice(clean.lastIndexOf('/') + 1) || text;
  }

  /** 日期控件回显：字符串转 Date，避免 nz-date-picker 类型错误 */
  get dateValue(): Date | null {
    if (!this.value) return null;
    if (this.value instanceof Date) return this.value;
    const text = String(this.value);
    if (this.widgetType === 'time') {
      const [h, m, s] = text.split(':').map((item) => Number(item));
      if (Number.isFinite(h)) {
        const date = new Date(1970, 0, 1, h || 0, m || 0, s || 0);
        return date;
      }
      return null;
    }
    const date = new Date(text.replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? null : date;
  }

  /** 多选值缓存：每次变更检测都返回同一数组，避免 NgModel 因引用变化反复回写造成死循环 */
  private multiRaw: unknown;
  private multiValue: string[] = [];

  get selectValue(): any {
    if (!this.isMulti) return this.value;
    if (this.multiRaw !== this.value) {
      this.multiRaw = this.value;
      this.multiValue = FieldInputComponent.toMultiArray(this.value);
    }
    return this.multiValue;
  }

  /** 多选值归一：数组 / 逗号串 / JSON 串 */
  private static toMultiArray(v: any): string[] {
    if (v == null || v === '') return [];
    if (Array.isArray(v)) return v.map(String);
    const text = String(v).trim();
    if (!text) return [];
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      /* 非 JSON，按逗号串处理 */
    }
    return text.split(',').filter(Boolean);
  }

  onSelectChange(v: any): void {
    if (!this.isMulti) {
      // 数值映射键回传数字，避免后端模型绑定失败
      const text = v == null ? '' : String(v);
      const numeric = !!this.field?.mapField && /^-?\d+$/.test(text);
      this.valueChange.emit(v === undefined || v === null ? '' : numeric ? Number(text) : v);
      return;
    }
    const array = Array.isArray(v) ? v : FieldInputComponent.toMultiArray(v);
    this.valueChange.emit(array.join(','));
  }

  // ── 时长 ──
  get spanUnit(): TimeSpanUnit {
    return (this.mapping.props?.['unit'] as TimeSpanUnit) ?? timeSpanUnitOfDescription(this.field?.description);
  }

  spanParts: TimeSpanParts = { hours: 0, minutes: 0, seconds: 0 };

  get spanPartsList() {
    return [
      { key: 'hours' as const, value: this.spanParts.hours, max: undefined, step: 1, hint: this.i18n.t('form.hour') },
      { key: 'minutes' as const, value: this.spanParts.minutes, max: 59, step: 1, hint: this.i18n.t('form.minute') },
      {
        key: 'seconds' as const,
        value: this.spanParts.seconds,
        max: 59,
        step: this.spanUnit === 'milliseconds' ? 0.001 : 1,
        hint: this.i18n.t('form.second'),
      },
    ];
  }

  onSpanChange(key: keyof TimeSpanParts, v: any): void {
    this.spanParts = { ...this.spanParts, [key]: Number(v ?? 0) || 0 };
    this.valueChange.emit(joinTimeSpan(this.spanParts, this.spanUnit));
  }

  // ── 地区级联 ──
  areaOptions: AreaOption[][] = [];
  areaPath: number[] = [];
  private areaCascade: ReturnType<typeof createAreaCascade> | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.field) return;

    if (changes['field']) {
      this.loadOptions();
      this.showPreview = false;
      this.jsonError = '';
    }

    if (this.widgetType === 'timeSpan') {
      this.spanParts = splitTimeSpan(this.value, this.spanUnit);
    }

    if (this.widgetType === 'area') {
      void this.syncArea(changes['field'] ? true : false);
    }
  }

  /** 选项来源：dataSource 优先，其次 lovCode 异步查询 */
  private loadOptions() {
    const src = this.mapping.props?.['dataSource'] ?? this.field?.dataSource;
    if (src) {
      this.options = this.parseDataSource(src);
      return;
    }
    this.options = [];
    const code = this.field?.lovCode;
    if (code && !this.lovLoaded) {
      this.lovLoaded = true;
      void this.loadLov(code);
    }
  }

  private parseDataSource(src: unknown): SelectOption[] {
    try {
      const map = (typeof src === 'string' ? JSON.parse(src) : src) as unknown;
      if (Array.isArray(map)) {
        return map.map((item) => {
          const row = item as { value?: unknown; label?: unknown; text?: unknown; name?: unknown };
          return { value: String(row.value ?? row.name ?? ''), label: String(row.label ?? row.text ?? row.name ?? row.value ?? '') };
        });
      }
      if (map && typeof map === 'object') {
        return Object.entries(map as Record<string, unknown>).map(([value, label]) => ({
          value,
          label: typeof label === 'object' && label
            ? String((label as { text?: unknown; name?: unknown }).text ?? (label as { name?: unknown }).name ?? value)
            : String(label),
        }));
      }
      return [];
    } catch {
      return [];
    }
  }

  private async loadLov(code: string) {
    try {
      // /Cube/Lookup 按枚举类型名建索引（不含 Enum. 前缀），列表型值集直接使用编码
      const key = code.startsWith('Enum.') ? code.slice(5) : code;
      const res = await this.apiService.page.lookup(key);
      this.options = parseLovOptions(res.data, [key, code]);
    } catch {
      /* LOV 加载失败保留空选项，后端最终校验 */
    }
  }

  // ── 富文本 / Markdown / Json ──
  onHtmlChange(value: string) {
    this.valueChange.emit(value);
  }

  onMarkdownChange(value: string) {
    this.valueChange.emit(value);
  }

  onJsonChange(value: string) {
    this.jsonError = '';
    if (value && value.trim() && !isValidJsonText(value)) {
      this.jsonError = this.i18n.t('form.jsonInvalid');
    }
    this.valueChange.emit(value);
  }

  formatJson() {
    if (!isValidJsonText(this.value)) {
      this.jsonError = this.i18n.t('form.jsonInvalidFormat');
      return;
    }
    this.jsonError = '';
    this.valueChange.emit(formatJsonText(this.value));
  }

  compactJson() {
    if (!isValidJsonText(this.value)) {
      this.jsonError = this.i18n.t('form.jsonInvalidFormat');
      return;
    }
    this.jsonError = '';
    this.valueChange.emit(compactJsonText(this.value));
  }

  // ── 附件 ──
  pickFile(kind: 'image' | 'file') {
    this.uploadKind = kind;
    this.fileInput?.nativeElement.click();
  }

  async onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const accept = this.uploadKind === 'image' ? IMAGE_ACCEPT : FILE_ACCEPT;
    const check = validateUpload(file, { accept, maxSizeMB: 10 });
    if (!check.ok) {
      this.message.error(
        check.reason === 'size'
          ? this.i18n.t('form.uploadTooLargeMb', 10, check.sizeMB)
          : this.i18n.t('form.uploadTypeError', check.ext || this.i18n.t('common.unknown')),
      );
      return;
    }
    if (!this.typePath) {
      this.message.warning(this.i18n.t('form.uploadNoEntity'));
      return;
    }
    this.uploading = true;
    try {
      const res = await this.apiService.page.uploadFile(this.typePath, file, { id: Number(this.recordId) || 0 });
      const data = res.data as { filePath?: string; path?: string; url?: string; attId?: number } | string | undefined;
      const value = typeof data === 'string'
        ? data
        : data?.filePath ?? data?.path ?? data?.url ?? (data?.attId ? String(data.attId) : '');
      if (!value) throw new Error(this.i18n.t('form.uploadNoUrl'));
      this.valueChange.emit(value);
      this.message.success(this.i18n.t('form.uploadSuccess'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('form.uploadFailed'));
    } finally {
      this.uploading = false;
    }
  }

  private async syncArea(reset: boolean): Promise<void> {
    if (reset || !this.areaCascade) {
      const level = Number(this.mapping.props?.['areaLevel'] ?? 3) || 3;
      this.areaCascade = createAreaCascade(this.apiService.api.area, level);
      const state = await this.areaCascade.init(Number(this.value ?? 0) || 0);
      this.areaOptions = state.options;
      this.areaPath = state.path;
      return;
    }

    const current = this.areaCascade.snapshot.value;
    if (Number(this.value ?? 0) !== Number(current ?? 0)) {
      const state = await this.areaCascade.init(Number(this.value ?? 0) || 0);
      this.areaOptions = state.options;
      this.areaPath = state.path;
    }
  }

  async onAreaChange(level: number, v: any): Promise<void> {
    if (!this.areaCascade) return;
    const state = await this.areaCascade.selectLevel(level, v === '' || v == null ? null : Number(v));
    this.areaOptions = state.options;
    this.areaPath = state.path;
    this.valueChange.emit(state.value ?? '');
  }

  /** 搜索区显示用：日期/时长等格式化文本 */
  displayValue(): string {
    return formatDateTime(this.value);
  }
}

