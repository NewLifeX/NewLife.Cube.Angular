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
import { TranslatePipe } from '../utils/translate.pipe';
import {
  mergeSelectedUserOption,
  normalizeUserId,
  toUserOption,
  unwrapUserSearchItems,
  type UserOption,
} from '../utils/user-search';

/**
 * 远程用户模糊选择。
 *
 * 用于日志等大基数关联字段（后端 `itemType=user`）：输入用户名/昵称/手机号，
 * 调 `/Cube/UserSearch?key=` 取前 20 条建议，提交用户编号；不预加载全量用户。
 */
@Component({
  selector: 'app-user-search-select',
  standalone: true,
  imports: [FormsModule, NzSelectModule, TranslatePipe],
  template: `
    <nz-select
      class="user-search-select"
      [ngModel]="selectedId"
      (ngModelChange)="onSelect($event)"
      [nzShowSearch]="true"
      [nzServerSearch]="true"
      [nzLoading]="loading"
      [nzAllowClear]="true"
      [nzDisabled]="disabled"
      [nzPlaceHolder]="placeholder || ('search.userHint' | t)"
      [nzNotFoundContent]="(loading ? 'common.loading' : 'common.empty') | t"
      (nzOnSearch)="onSearch($event)"
      (nzOpenChange)="onOpenChange($event)"
      style="width: 100%">
      @for (opt of options; track opt.value) {
        <nz-option [nzValue]="opt.value" [nzLabel]="opt.label"></nz-option>
      }
    </nz-select>
  `,
  styles: [`
    .user-search-select {
      width: 100%;
      min-width: 160px;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserSearchSelectComponent implements OnInit, OnChanges, OnDestroy {
  /** 当前用户编号（支持 URL 预填的字符串编号） */
  @Input() value: number | string | null | undefined;
  @Input() placeholder = '';
  @Input() disabled = false;
  @Output() valueChange = new EventEmitter<number | undefined>();

  options: UserOption[] = [];
  loading = false;

  private timer: ReturnType<typeof setTimeout> | null = null;
  private seq = 0;

  constructor(private readonly api: ApiService) {}

  get selectedId(): number | undefined {
    return normalizeUserId(this.value);
  }

  ngOnInit(): void {
    void this.load('');
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['value']) return;
    const id = this.selectedId;
    if (!id) return;
    // 外部回填（如 URL userId）但当前选项没有该用户时，补一个编号占位
    this.options = mergeSelectedUserOption(this.options, id);
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  onSelect(value: number | null): void {
    this.valueChange.emit(normalizeUserId(value));
  }

  onSearch(keyword: string): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.load((keyword ?? '').trim()), 300);
  }

  onOpenChange(open: boolean): void {
    if (open && !this.options.length && !this.loading) void this.load('');
  }

  private async load(keyword: string): Promise<void> {
    const current = ++this.seq;
    this.loading = true;
    try {
      const res = await this.api.api.client.get('/Cube/UserSearch', {
        params: keyword ? { key: keyword } : undefined,
      });
      if (current !== this.seq) return;
      const previous = this.options;
      const list = unwrapUserSearchItems(res.data).map(toUserOption).filter((item): item is UserOption => item != null);
      // 搜索结果可能不含当前选中用户，保留原选项避免回显变成编号
      this.options = mergeSelectedUserOption(list, this.selectedId, previous);
    } catch {
      if (current === this.seq) this.options = [];
    } finally {
      if (current === this.seq) this.loading = false;
    }
  }
}
