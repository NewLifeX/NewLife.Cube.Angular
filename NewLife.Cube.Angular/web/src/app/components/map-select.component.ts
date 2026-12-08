import {
  ChangeDetectionStrategy,
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  OnInit,
  Output,
  SimpleChanges,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { ApiService } from '../services/api.service';
import type { MapProviderMeta } from '../utils/meta-extras';
import {
  mapSearchRequest,
  mergeSelectedMapOption,
  toMapOptions,
  type MapOption,
} from '../utils/map-search';
import { TranslatePipe } from '../utils/translate.pipe';

/**
 * 关联字段远程模糊选择（推荐指标 SPA-20r）。
 *
 * 适用于后端只下发 `mapProvider`（无 `dataSource`）的大基数外键：用户走
 * `/Cube/UserSearch?key=`，其它实体走 `/api/{entity}?q=` 取前 20 条；
 * 选项显示 `mapProvider.display`，提交关联键（数字）。
 */
@Component({
  selector: 'app-map-select',
  standalone: true,
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <nz-select
      class="map-select"
      [ngModel]="selectedValue"
      (ngModelChange)="onSelect($event)"
      [nzShowSearch]="true"
      [nzServerSearch]="true"
      [nzLoading]="loading"
      [nzAllowClear]="true"
      [nzDisabled]="disabled"
      [nzPlaceHolder]="placeholder || ('search.mapHint' | t)"
      [nzNotFoundContent]="(loading ? 'common.loading' : 'common.empty') | t"
      (nzOnSearch)="onSearch($event)"
      (nzOpenChange)="onOpenChange($event)"
      style="width: 100%">
      @for (opt of options; track opt.value) {
        <nz-option [nzValue]="opt.value" [nzLabel]="opt.label"></nz-option>
      }
    </nz-select>
  `,
  styles: [
    `
      .map-select {
        width: 100%;
        min-width: 160px;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MapSelectComponent implements OnInit, OnChanges, OnDestroy {
  /** 当前关联键（支持 URL 预填的字符串编号） */
  @Input() value: number | string | null | undefined;
  /** 关联表信息（后端 mapProvider） */
  @Input() provider!: MapProviderMeta;
  @Input() placeholder = '';
  @Input() disabled = false;
  @Output() valueChange = new EventEmitter<number | string | undefined>();

  options: MapOption[] = [];
  loading = false;

  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  constructor(private readonly api: ApiService) {}

  get selectedValue(): number | string | undefined {
    const value = this.value;
    if (value === null || value === undefined || value === '') return undefined;
    return value;
  }

  ngOnInit(): void {
    void this.load('');
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['provider']) {
      this.options = [];
      void this.load('');
      return;
    }
    if (!changes['value']) return;
    const selected = this.selectedValue;
    if (selected === undefined) return;
    // 外部回填（如 URL 参数）但当前选项没有该键时，补一个编号占位
    this.options = mergeSelectedMapOption(this.options, selected);
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  onSelect(value: number | string | null): void {
    if (value === null || value === undefined || value === '') {
      this.valueChange.emit(undefined);
      return;
    }
    // 整型关联键按数字提交，避免后端反序列化失败
    const number = Number(value);
    this.valueChange.emit(Number.isFinite(number) && String(value).trim() !== '' ? number : value);
  }

  onSearch(keyword: string): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load((keyword ?? '').trim()), 300);
  }

  onOpenChange(open: boolean): void {
    if (open && !this.options.length && !this.loading) void this.load('');
  }

  private async load(keyword: string): Promise<void> {
    if (!this.provider?.entity) return;
    const current = ++this.seq;
    this.loading = true;
    try {
      const request = mapSearchRequest(this.provider, keyword);
      const res = await this.api.api.client.get(request.url, { params: request.params });
      if (current !== this.seq) return;
      const list = toMapOptions(res.data, this.provider);
      // 搜索结果可能不含当前选中项，保留原选项避免回显变成编号
      this.options = mergeSelectedMapOption(list, this.selectedValue, this.options);
    } catch {
      if (current === this.seq) this.options = [];
    } finally {
      if (current === this.seq) this.loading = false;
    }
  }
}
