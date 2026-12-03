import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzIconModule } from 'ng-zorro-antd/icon';
import type { DataField } from '@newlifex/cube';
import { buildColumnPrefs, defaultColumnPrefs, type ColumnPrefs } from '../utils/columns';

/** 列设置：显示/隐藏与顺序调整，变更立即回传 */
@Component({
  selector: 'app-column-setting',
  standalone: true,
  imports: [CommonModule, FormsModule, NzPopoverModule, NzButtonModule, NzCheckboxModule, NzIconModule],
  template: `
    <button nz-button type="button" nz-popover nzPopoverTrigger="click" nzPopoverPlacement="bottomLeft"
      [nzPopoverContent]="content" (nzPopoverVisibleChange)="onVisibleChange($event)">
      <span nz-icon nzType="setting"></span>列设置
    </button>
    <ng-template #content>
      <div class="column-setting">
        <div class="column-header">
          <span>显示列与顺序</span>
          <button nz-button nzType="link" nzSize="small" (click)="reset()">恢复默认</button>
        </div>
        <div class="column-list">
          @for (field of orderedFields; track field.name; let i = $index) {
            <div class="column-row">
              <label nz-checkbox [ngModel]="!hidden.has(field.name.toLowerCase())" (ngModelChange)="toggle(field.name, $event)">
                {{ field.header || field.displayName || field.name }}
              </label>
              <span class="column-actions">
                <button nz-button nzType="text" nzSize="small" [disabled]="i === 0" nz-tooltip="上移" (click)="move(i, -1)">↑</button>
                <button nz-button nzType="text" nzSize="small" [disabled]="i === orderedFields.length - 1" nz-tooltip="下移" (click)="move(i, 1)">↓</button>
              </span>
            </div>
          }
        </div>
      </div>
    </ng-template>
  `,
  styles: [
    `
      .column-setting {
        width: 280px;
        max-height: 360px;
        display: flex;
        flex-direction: column;
      }
      .column-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 6px;
      }
      .column-list {
        overflow-y: auto;
      }
      .column-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 2px 0;
      }
      .column-actions {
        display: flex;
        gap: 2px;
      }
    `,
  ],
})
export class ColumnSettingComponent implements OnChanges {
  @Input() fields: DataField[] = [];
  @Input() prefs: ColumnPrefs = { hidden: [], order: [] };
  @Output() prefsChange = new EventEmitter<ColumnPrefs>();

  orderedFields: DataField[] = [];
  hidden = new Set<string>();

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['fields'] || changes['prefs']) this.sync();
  }

  onVisibleChange(visible: boolean) {
    if (visible) this.sync();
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
    this.orderedFields = ordered;

    const hidden = new Set((this.prefs?.hidden ?? []).map((name) => name.toLowerCase()));
    if (!this.prefs?.order?.length) {
      for (const field of this.fields) {
        if (field.visible === false) hidden.add(field.name.toLowerCase());
      }
    }
    this.hidden = hidden;
  }

  toggle(name: string, checked: boolean) {
    if (checked) this.hidden.delete(name.toLowerCase());
    else this.hidden.add(name.toLowerCase());
    this.emit();
  }

  move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= this.orderedFields.length) return;
    const next = [...this.orderedFields];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    this.orderedFields = next;
    this.emit();
  }

  reset() {
    const prefs = defaultColumnPrefs(this.fields);
    this.prefs = prefs;
    this.sync();
    this.prefsChange.emit(prefs);
  }

  private emit() {
    const prefs = buildColumnPrefs(this.orderedFields, Array.from(this.hidden));
    this.prefs = prefs;
    this.prefsChange.emit(prefs);
  }
}
