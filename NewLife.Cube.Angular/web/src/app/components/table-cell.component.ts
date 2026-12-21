import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import type { DataField } from '@newlifex/cube';
import { getFieldValue, resolveUrl } from '@newlifex/cube';
import {
  attachmentUrl,
  boolOf,
  cellText,
  hasDictionary,
  isLongTextCell,
  linkTemplateHasValue,
  resolveCellKind,
  widgetOf,
  type CellKind,
} from '../utils/table';
import { sanitizeHtml } from '../utils/sanitize';
import { formatJsonText } from '../utils/json';
import { I18nService } from '../services/i18n.service';
import { renderMarkdown } from '../utils/markdown';
import { TranslatePipe } from '../utils/translate.pipe';

/**
 * 列表单元格渲染（C-03 / C-11 / C-13）。
 *
 * 按 ItemType 输出：布尔 ✓/✗、枚举标签、多选标签组、颜色块、图标、图片缩略图、
 * 附件链接、超链接、富文本/Markdown 摘要、JSON 代码、数值千分位、密码掩码。
 * 自定义渲染器通过字段 `view` / `renderer` 命中 tag/badge/image/link 等预设。
 */
@Component({
  selector: 'app-table-cell',
  standalone: true,
  imports: [NzIconModule, NzTagModule, NzTooltipModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @switch (kind) {
      @case ('boolean') {
        <span class="cell-boolean" [class.status-success]="isTrue" [class.status-danger]="!isTrue">
          {{ isTrue ? '✓' : '✗' }}
        </span>
      }
      @case ('enum') {
        @if (renderer === 'badge' || renderer === 'tag' || hasDictionary(field)) {
          <nz-tag [nzColor]="tagColor">{{ text }}</nz-tag>
        } @else {
          {{ text }}
        }
      }
      @case ('multi') {
        @for (item of multiValues; track $index) {
          <nz-tag>{{ item }}</nz-tag>
        }
      }
      @case ('color') {
        <span class="cell-color-dot">
          <span class="cell-color-swatch" [style.background]="text || '#000000'"></span>
          <span>{{ text }}</span>
        </span>
      }
      @case ('icon') {
        <span nz-icon [nzType]="text || 'appstore'"></span>
      }
      @case ('image') {
        <a [href]="imageUrl" target="_blank" rel="noopener noreferrer" [nz-tooltip]="text">
          <img class="cell-image" [src]="imageUrl" [alt]="text" loading="lazy" />
        </a>
      }
      @case ('file') {
        <a [href]="fileUrl" target="_blank" rel="noopener noreferrer">
          <span nz-icon nzType="paper-clip"></span>{{ text || ('common.download' | t) }}
        </a>
      }
      @case ('link') {
        @if (linkable) {
          <a [href]="url" [target]="field.target === '_blank' ? '_blank' : null" rel="noopener noreferrer"
            (click)="onLink($event)">{{ text || field.text || ('common.view' | t) }}</a>
        } @else {
          <span class="cell-empty">—</span>
        }
      }
      @case ('html') {
        <span class="cell-ellipsis" [class.cell-ellipsis--wide]="auditDetail" [nz-tooltip]="text" [innerHTML]="html"></span>
      }
      @case ('markdown') {
        <span class="cell-ellipsis ai-md" [nz-tooltip]="text" [innerHTML]="html"></span>
      }
      @case ('json') {
        <code class="cell-ellipsis" [nz-tooltip]="jsonPretty">{{ text }}</code>
      }
      @case ('password') {
        <span class="mono">{{ text }}</span>
      }
      @case ('number') {
        <span class="cell-number">{{ text }}</span>
      }
      @case ('timespan') {
        <span class="cell-number">{{ text }}</span>
      }
      @default {
        @if (isLongTextCell(field)) {
          <span class="cell-ellipsis" [nz-tooltip]="text">{{ text }}</span>
        } @else {
          {{ text }}
        }
      }
    }
  `,
  styles: [
    `
      :host {
        display: inline;
      }
    `,
  ],
})
export class TableCellComponent {
  @Input() field!: DataField;
  @Input() row: Record<string, unknown> = {};
  /** 审计日志详情列：按列宽铺开，不再受普通摘要 240px 上限约束 */
  @Input() auditDetail = false;
  @Output() linkClick = new EventEmitter<Event>();

  constructor(
    private sanitizer: DomSanitizer,
    private i18n: I18nService,
  ) {}

  get kind(): CellKind {
    const renderer = this.renderer;
    if (renderer === 'link') return 'link';
    if (renderer === 'image') return 'image';
    if (renderer === 'markdown') return 'markdown';
    if (renderer === 'json') return 'json';
    if (renderer === 'tag' || renderer === 'badge') {
      const base = resolveCellKind(this.field);
      return base === 'boolean' ? 'boolean' : 'enum';
    }
    return resolveCellKind(this.field);
  }

  get renderer(): string {
    const field = this.field as { view?: string; renderer?: string };
    return (field.renderer ?? field.view ?? '').toLowerCase();
  }

  get value(): unknown {
    return getFieldValue(this.row, this.field.name);
  }

  get text(): string {
    if (this.field.text) {
      return this.field.text.replace(/\{([^}]+)\}/g, (match, name: string) => {
        const key = Object.keys(this.row).find((k) => k.toLowerCase() === name.toLowerCase());
        return key ? String(this.row[key] ?? '') : match;
      });
    }
    const alt = this.field.valueField ? getFieldValue(this.row, this.field.valueField) : undefined;
    if (alt !== undefined && alt !== null && alt !== '') return cellText(this.field, alt, this.i18n.lang());
    return cellText(this.field, this.value, this.i18n.lang());
  }

  get isTrue(): boolean {
    return boolOf(this.value);
  }

  get multiValues(): string[] {
    return this.text ? this.text.split(',').map((item) => item.trim()).filter(Boolean) : [];
  }

  get tagColor(): string {
    const text = this.text;
    if (!text) return 'default';
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) & 0xffff;
    return ['blue', 'green', 'orange', 'purple', 'cyan', 'magenta', 'gold', 'geekblue'][hash % 8];
  }

  get url(): string {
    return this.field.url ? resolveUrl(this.field.url, this.row) : '#';
  }

  /** 行占位符都有值才渲染链接；空 TraceId 不再拼出指向空 id 的星尘地址 */
  get linkable(): boolean {
    return !!this.field.url && linkTemplateHasValue(this.field.url, this.row);
  }

  get imageUrl(): string {
    const value = this.value;
    if (typeof value === 'string' && /^(data:|https?:|\/)/i.test(value)) return value;
    return attachmentUrl(value ?? this.text, 'image');
  }

  get fileUrl(): string {
    const value = this.value;
    if (typeof value === 'string' && /^(data:|https?:|\/)/i.test(value)) return value;
    return attachmentUrl(value ?? this.text, 'file');
  }

  get html(): SafeHtml {
    const text = String(this.value ?? '');
    const raw = this.kind === 'markdown' ? renderMarkdown(text) : text;
    return this.sanitizer.bypassSecurityTrustHtml(sanitizeHtml(raw));
  }

  /** JSON 完整格式化文本，用于悬浮提示 */
  get jsonPretty(): string {
    return formatJsonText(this.value ?? this.text);
  }

  /** 判断字段是否有关联字典（供类型判断） */
  hasDictionary = (field: DataField): boolean => hasDictionary(field);

  isLongTextCell = (field: DataField): boolean => isLongTextCell(field);

  widgetOf = (field: DataField): string => widgetOf(field);

  onLink(event: Event) {
    this.linkClick.emit(event);
  }
}
