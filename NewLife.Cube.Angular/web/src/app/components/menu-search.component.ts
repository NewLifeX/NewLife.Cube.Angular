import { Component, ElementRef, EventEmitter, Input, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzInputModule } from 'ng-zorro-antd/input';
import type { MenuItem } from '@newlifex/cube';
import { flattenMenus, isSearchableMenu, searchMenus, type FlatMenuItem, type MenuSearchResult } from '../utils/menu-search';
import { AppService } from '../services/app.service';
import { TranslatePipe } from '../utils/translate.pipe';
import { normalizeLegacyMenuUrl } from '../utils/menu-url';

interface HighlightPart {
  text: string;
  hit: boolean;
}

/** 菜单搜索弹窗（Ctrl+K）：模糊匹配显示名/名称/拼音/首字母/地址，高亮命中并支持快捷入口 */
@Component({
  selector: 'app-menu-search',
  standalone: true,
  imports: [FormsModule, NzModalModule, NzInputModule,
    TranslatePipe,
  ],
  template: `
    <nz-modal [(nzVisible)]="visible" [nzTitle]="appService.t('menu.search')" [nzFooter]="null" [nzWidth]="560" [nzAutofocus]="null" (nzAfterOpen)="focusInput()" (nzOnCancel)="close()">
      <ng-container *nzModalContent>
        <input
          #searchInput
          nz-input
          [(ngModel)]="keyword"
          name="menuKeyword"
          [placeholder]="appService.t('menu.searchPlaceholder')"
          (ngModelChange)="onKeywordChange()"
          (keydown)="onKeydown($event)" />
        <div class="results">
          @if (!keyword.trim()) {
            @if (quickLinks.length) {
              <p class="hint">{{ appService.t('menu.quickLinks') }}</p>
              @for (item of quickLinks; track item.id) {
                <div class="result" (click)="selectUrl(item.url)">
                  <span class="title">{{ item.title }}</span>
                  <span class="path">{{ item.path }}</span>
                </div>
              }
            } @else {
              <p class="hint">{{ 'menu.searchHint' | t }}</p>
            }
          } @else if (!results.length) {
            <p class="hint">{{ appService.t('menu.searchEmpty') }}</p>
          } @else {
            @for (item of results; track item.menu.id; let i = $index) {
              <div class="result" [class.active]="i === activeIndex" (mouseenter)="activeIndex = i" (click)="select(item)">
                <span class="title">
                  @for (part of highlight(item.menu.title); track $index) {
                    @if (part.hit) { <mark>{{ part.text }}</mark> } @else { {{ part.text }} }
                  }
                </span>
                <span class="path">{{ item.menu.path }}</span>
              </div>
            }
          }
        </div>
        <p class="shortcut">{{ appService.t('menu.shortcut') }}</p>
      </ng-container>
    </nz-modal>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .results {
        margin-top: 12px;
        max-height: 360px;
        overflow-y: auto;
      }
      .hint {
        color: var(--text-3);
        font-size: 13px;
      }
      .result {
        display: flex;
        flex-direction: column;
        padding: 8px 10px;
        border-radius: 6px;
        cursor: pointer;
      }
      .result.active {
        background: var(--brand-bg);
      }
      .title {
        font-size: 14px;
      }
      .path {
        font-size: 12px;
        color: var(--text-3);
      }
      mark {
        padding: 0 1px;
        background: #ffe58f;
        color: inherit;
        border-radius: 2px;
      }
      .shortcut {
        margin: 8px 0 0;
        text-align: right;
        font-size: 12px;
        color: var(--text-4);
      }
    `,
  ],
})
export class MenuSearchComponent {
  @Input() menus: MenuItem[] = [];
  @Output() selected = new EventEmitter<string>();

  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  visible = false;
  keyword = '';
  results: MenuSearchResult[] = [];
  activeIndex = 0;

  constructor(public appService: AppService) {}

  /** 快捷入口：名称或地址以 ~ 开头且参与搜索的隐藏菜单 */
  get quickLinks(): FlatMenuItem[] {
    return flattenMenus(this.menus).filter(
      (item) => isSearchableMenu(item) && (item.name.startsWith('~') || item.url.startsWith('~')),
    );
  }

  open() {
    this.visible = true;
    this.keyword = '';
    this.results = [];
    this.activeIndex = 0;
    setTimeout(() => this.focusInput(), 50);
  }

  /** 模态打开后聚焦搜索框（nzAutofocus=null 避免关闭按钮抢焦点，Enter 才能命中结果） */
  focusInput() {
    this.searchInput?.nativeElement.focus();
  }

  close() {
    this.visible = false;
  }

  onKeywordChange() {
    this.results = searchMenus(this.menus, this.keyword);
    this.activeIndex = 0;
  }

  onKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (this.results.length) this.activeIndex = (this.activeIndex + 1) % this.results.length;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (this.results.length) this.activeIndex = (this.activeIndex - 1 + this.results.length) % this.results.length;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const hit = this.results[this.activeIndex];
      if (hit) this.select(hit);
    } else if (event.key === 'Escape') {
      this.close();
    }
  }

  select(item: MenuSearchResult) {
    this.selectUrl(item.menu.url);
  }

  selectUrl(url: string) {
    if (!url) return;
    const target = normalizeLegacyMenuUrl(url);
    this.selected.emit(target.startsWith('~') ? target.replace(/^~+/, '') : target);
    this.close();
  }

  /** 命中高亮：按当前关键词（首个词）切分标题 */
  highlight(text: string): HighlightPart[] {
    const source = text ?? '';
    const key = (this.keyword ?? '').trim().split(/\s+/)[0] ?? '';
    if (!key) return [{ text: source, hit: false }];
    const index = source.toLowerCase().indexOf(key.toLowerCase());
    if (index < 0) return [{ text: source, hit: false }];
    return [
      { text: source.slice(0, index), hit: false },
      { text: source.slice(index, index + key.length), hit: true },
      { text: source.slice(index + key.length), hit: false },
    ].filter((part) => part.text.length > 0);
  }
}
