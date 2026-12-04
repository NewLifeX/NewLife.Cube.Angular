import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzTagModule } from 'ng-zorro-antd/tag';
import type { DataField } from '@newlifex/cube';
import { buildColumnPrefs, defaultColumnPrefs, type ColumnPrefs } from '../utils/columns';
import { I18nService } from '../services/i18n.service';
import { TranslatePipe } from '../utils/translate.pipe';

interface ColumnRow {
  field: DataField;
  name: string;
  title: string;
  visible: boolean;
  fixed: '' | 'left' | 'right';
}

/**
 * 列设置抽屉（C-04）。
 *
 * 右侧抽屉容纳全部字段：勾选显隐、拖动排序（同时保留上下移按钮保证键盘可达）、
 * 左/右固定列、恢复默认。变更立即回传，父组件负责持久化。
 */
@Component({
  selector: 'app-column-setting',
  standalone: true,
  imports: [FormsModule, NzButtonModule, NzCheckboxModule, NzDrawerModule, NzRadioModule, NzIconModule, NzTagModule,
    TranslatePipe,
  ],
  template: `
    <button nz-button type="button" (click)="open()">
      <span nz-icon nzType="setting"></span>{{ 'list.columns' | t }}</button>
    <nz-drawer
      [nzVisible]="visible"
      [nzTitle]="'column.title' | t"
      nzPlacement="right"
      [nzWidth]="380"
      (nzOnClose)="visible = false"
    >
      <ng-container *nzDrawerContent>
        <div class="column-toolbar">
          <span class="muted">{{ 'column.dragHint' | t }}</span>
          <button nz-button nzType="link" nzSize="small" (click)="reset()">{{ 'column.reset' | t }}</button>
        </div>
        <div class="column-list">
          @for (row of rows; track row.name; let i = $index) {
            <div
              class="column-row"
              [class.dragging]="dragIndex === i"
              draggable="true"
              (dragstart)="onDragStart(i)"
              (dragover)="$event.preventDefault()"
              (drop)="onDrop(i)"
              (dragend)="dragIndex = -1"
            >
              <span nz-icon nzType="menu" class="drag-handle" aria-hidden="true"></span>
              <label nz-checkbox [ngModel]="row.visible" (ngModelChange)="toggle(row, $event)">{{ row.title }}</label>
              <nz-tag class="column-fixed-tag" [nzColor]="row.fixed ? 'blue' : undefined" (click)="cycleFixed(row)">
                {{ fixedLabel(row.fixed) }}
              </nz-tag>
              <span class="column-actions">
                <button nz-button nzType="text" nzSize="small" [disabled]="i === 0" [aria-label]="'column.moveUp' | t" (click)="move(i, -1)">
                  <span nz-icon nzType="up"></span>
                </button>
                <button nz-button nzType="text" nzSize="small" [disabled]="i === rows.length - 1" [aria-label]="'column.moveDown' | t" (click)="move(i, 1)">
                  <span nz-icon nzType="down"></span>
                </button>
              </span>
            </div>
          }
        </div>
      </ng-container>
    </nz-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .column-toolbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: var(--sp-2);
      }
      .column-list {
        display: grid;
        gap: 2px;
      }
      .column-row {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        padding: var(--sp-1) var(--sp-2);
        border-radius: var(--radius);
        background: var(--bg-card);
        border: 1px solid transparent;
      }
      .column-row:hover {
        background: var(--bg-fill-2);
      }
      .column-row.dragging {
        border-color: var(--brand);
        opacity: 0.6;
      }
      .drag-handle {
        color: var(--text-4);
        cursor: grab;
      }
      .column-row label {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .column-fixed-tag {
        cursor: pointer;
        user-select: none;
      }
      .column-actions {
        display: flex;
        gap: 2px;
      }
    `,
  ],
})
export class ColumnSettingComponent implements OnChanges {
  constructor(private readonly i18n: I18nService) {}

  @Input() fields: DataField[] = [];
  @Input() prefs: ColumnPrefs = { hidden: [], order: [], fixed: {} };
  @Output() prefsChange = new EventEmitter<ColumnPrefs>();

  visible = false;
  rows: ColumnRow[] = [];
  dragIndex = -1;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['fields'] || changes['prefs']) this.sync();
  }

  open() {
    this.sync();
    this.visible = true;
  }

  private sync() {
    const order = this.prefs?.order?.length ? this.prefs.order : this.fields.map((field) => field.name);
    const byName = new Map(this.fields.map((field) => [field.name.toLowerCase(), field]));
    const ordered: DataField[] = [];
    for (const name of order) {
      const field = byName.get(name.toLowerCase());
      if (field && !ordered.includes(field)) ordered.push(field);
    }
    for (const field of this.fields) {
      if (!ordered.includes(field)) ordered.push(field);
    }

    const hidden = new Set((this.prefs?.hidden ?? []).map((name) => name.toLowerCase()));
    if (!this.prefs?.order?.length) {
      for (const field of this.fields) {
        if (field.visible === false) hidden.add(field.name.toLowerCase());
      }
    }
    const fixed = new Map(Object.entries(this.prefs?.fixed ?? {}).map(([key, value]) => [key.toLowerCase(), value]));

    this.rows = ordered.map((field) => ({
      field,
      name: field.name,
      title: field.header || field.displayName || field.name,
      visible: !hidden.has(field.name.toLowerCase()),
      fixed: (fixed.get(field.name.toLowerCase()) ?? field.fixed ?? '') as '' | 'left' | 'right',
    }));
  }

  toggle(row: ColumnRow, checked: boolean) {
    row.visible = checked;
    this.emit();
  }

  fixedLabel(fixed: '' | 'left' | 'right'): string {
    return fixed === 'left'
      ? this.i18n.t('column.leftFixed')
      : fixed === 'right'
        ? this.i18n.t('column.rightFixed')
        : this.i18n.t('column.fixedNone');
  }

  cycleFixed(row: ColumnRow) {
    row.fixed = row.fixed === '' ? 'left' : row.fixed === 'left' ? 'right' : '';
    this.emit();
  }

  move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= this.rows.length) return;
    const next = [...this.rows];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    this.rows = next;
    this.emit();
  }

  onDragStart(index: number) {
    this.dragIndex = index;
  }

  onDrop(index: number) {
    if (this.dragIndex < 0 || this.dragIndex === index) return;
    const next = [...this.rows];
    const [item] = next.splice(this.dragIndex, 1);
    next.splice(index, 0, item);
    this.rows = next;
    this.dragIndex = -1;
    this.emit();
  }

  reset() {
    const prefs = defaultColumnPrefs(this.fields);
    this.prefs = prefs;
    this.sync();
    this.prefsChange.emit(prefs);
  }

  private emit() {
    const hidden = this.rows.filter((row) => !row.visible).map((row) => row.name);
    const prefs = buildColumnPrefs(this.rows.map((row) => row.field), hidden);
    prefs.order = this.rows.map((row) => row.name);
    prefs.fixed = {};
    for (const row of this.rows) {
      if (row.fixed) prefs.fixed[row.name] = row.fixed;
    }
    this.prefs = prefs;
    this.prefsChange.emit(prefs);
  }
}
