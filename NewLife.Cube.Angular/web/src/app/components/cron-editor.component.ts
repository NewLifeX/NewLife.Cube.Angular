import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '../services/i18n.service';
import {
  CRON_PRESETS,
  CRON_RANGES,
  CRON_SEGMENTS,
  describeCron,
  isCronComplete,
  joinCron,
  splitCron,
  toCronSubmitValue,
  type CronSegment,
} from '../utils/cron';
import { TranslatePipe } from '../utils/translate.pipe';

/**
 * Cron 表达式编辑器（推荐指标 SPA-34r）。
 *
 * 六段（秒 分 时 日 月 周）分段输入 + 常用模板一键套用 + 当前表达式的人话预览；
 * 星期支持 MON 等缩写，提交前统一归一为数字；段数不足时给出提示。
 * 时间文本一律走 i18n 词表，组件本身不硬编码中文。
 */
@Component({
  selector: 'app-cron-editor',
  standalone: true,
  imports: [FormsModule, NzButtonModule, NzInputModule, NzTagModule, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="cron-editor">
      <div class="cron-presets">
        @for (preset of presets; track preset.value) {
          <nz-tag
            class="cron-preset"
            [nzColor]="isPresetActive(preset.value) ? 'processing' : undefined"
            [class.cron-preset--active]="isPresetActive(preset.value)"
            (click)="applyPreset(preset.value)"
          >{{ preset.key | t }}</nz-tag>
        }
      </div>

      <div class="cron-segments">
        @for (name of segments; track name; let index = $index) {
          <label class="cron-segment">
            <span class="cron-segment__label">{{ segmentLabel(name) }}</span>
            <input nz-input [ngModel]="parts[index]" (ngModelChange)="onSegmentChange(index, $event)"
              [placeholder]="rangeOf(name)" />
          </label>
        }
      </div>

      <div class="cron-raw">
        <span class="cron-raw__label">{{ 'cron.expression' | t }}</span>
        <input nz-input [ngModel]="text" (ngModelChange)="onRawChange($event)"
          [placeholder]="'cron.placeholder' | t" />
      </div>

      @if (summary) {
        <p class="cron-summary">{{ summary }}</p>
      } @else if (text && !complete) {
        <p class="cron-warning">{{ 'cron.incomplete' | t }}</p>
      }
    </div>
  `,
  styles: [
    `
      .cron-editor {
        display: flex;
        flex-direction: column;
        gap: 8px;
        width: 100%;
      }
      .cron-presets {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .cron-preset {
        cursor: pointer;
        margin: 0;
      }
      .cron-preset--active {
        font-weight: 600;
      }
      .cron-segments {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 6px;
      }
      .cron-segment {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .cron-segment__label,
      .cron-raw__label {
        font-size: 12px;
        color: var(--text-3);
      }
      .cron-raw {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .cron-summary,
      .cron-warning {
        margin: 0;
        font-size: 12px;
      }
      .cron-summary {
        color: var(--text-2);
      }
      .cron-warning {
        color: var(--danger);
      }
    `,
  ],
})
export class CronEditorComponent {
  /** 原始表达式 */
  @Input() value: string | null | undefined;
  @Output() valueChange = new EventEmitter<string>();

  readonly segments = CRON_SEGMENTS;
  readonly presets = CRON_PRESETS;

  constructor(private readonly i18n: I18nService) {}

  get text(): string {
    return this.value ?? '';
  }

  get parts(): string[] {
    return splitCron(this.text);
  }

  get complete(): boolean {
    return isCronComplete(this.text);
  }

  get summary(): string {
    return describeCron(this.text, (key, ...args) => this.i18n.t(key, ...args));
  }

  segmentLabel(name: CronSegment): string {
    return this.i18n.t(`cron.seg.${name}`);
  }

  rangeOf(name: CronSegment): string {
    return CRON_RANGES[name];
  }

  isPresetActive(value: string): boolean {
    return toCronSubmitValue(this.text) === value;
  }

  applyPreset(value: string): void {
    this.valueChange.emit(toCronSubmitValue(value));
  }

  onSegmentChange(index: number, value: string): void {
    const next = [...this.parts];
    next[index] = (value ?? '').trim() || '*';
    this.emit(joinCron(next));
  }

  onRawChange(value: string): void {
    this.emit(toCronSubmitValue(value ?? ''));
  }

  private emit(value: string): void {
    this.valueChange.emit(value);
  }
}
