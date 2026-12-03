import { Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzInputModule } from 'ng-zorro-antd/input';
import type { MenuItem } from '@newlifex/cube';
import { searchMenus, type MenuSearchResult } from '../utils/menu-search';

/** 菜单搜索弹窗（Ctrl+K）：模糊匹配显示名/名称/拼音/地址，回车跳转 */
@Component({
  selector: 'app-menu-search',
  standalone: true,
  imports: [CommonModule, FormsModule, NzModalModule, NzInputModule],
  template: `
    <nz-modal [(nzVisible)]="visible" nzTitle="搜索菜单" [nzFooter]="null" [nzWidth]="560" (nzOnCancel)="close()">
      <ng-container *nzModalContent>
        <input
          #searchInput
          nz-input
          [(ngModel)]="keyword"
          name="menuKeyword"
          placeholder="输入菜单名称、拼音或地址，回车跳转"
          (ngModelChange)="onKeywordChange()"
          (keydown)="onKeydown($event)" />
        <div class="results">
          @if (!keyword.trim()) {
            <p class="hint">支持中文、拼音全拼、首字母与地址搜索</p>
          } @else if (!results.length) {
            <p class="hint">没有匹配的菜单</p>
          } @else {
            @for (item of results; track item.menu.id; let i = $index) {
              <div class="result" [class.active]="i === activeIndex" (mouseenter)="activeIndex = i" (click)="select(item)">
                <span class="title">{{ item.menu.title }}</span>
                <span class="path">{{ item.menu.path }}</span>
              </div>
            }
          }
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: [
    `
      .results {
        margin-top: 12px;
        max-height: 360px;
        overflow-y: auto;
      }
      .hint {
        color: var(--cube-text-secondary);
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
        background: rgba(22, 119, 255, 0.1);
      }
      .title {
        font-size: 14px;
      }
      .path {
        font-size: 12px;
        color: var(--cube-text-secondary);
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

  open() {
    this.visible = true;
    this.keyword = '';
    this.results = [];
    this.activeIndex = 0;
    setTimeout(() => this.searchInput?.nativeElement.focus(), 50);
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
    if (!item.menu.url) return;
    this.selected.emit(item.menu.url);
    this.close();
  }
}
