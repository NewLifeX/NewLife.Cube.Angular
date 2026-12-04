import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { SlicePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { NotifyService } from '../services/notify.service';
import { notifyLevelColor, type NotificationItem } from '../utils/notify';
import { TranslatePipe } from '../utils/translate.pipe';

/**
 * 通知铃铛（F-01）。
 *
 * 未读徽标来自共享 NotifyService（SSE `count` 事件实时更新），点开加载最近未读，
 * 支持单条已读与「查看全部」跳到消息中心。
 */
@Component({
  selector: 'app-notify-bell',
  standalone: true,
  imports: [SlicePipe, RouterLink, NzBadgeModule, NzButtonModule, NzDropdownModule, NzEmptyModule, NzIconModule, NzTagModule, NzTooltipModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <a nz-dropdown [nzDropdownMenu]="bellMenu" nzTrigger="click" nzPlacement="bottomRight" class="bell" (nzVisibleChange)="onVisible($event)">
      <nz-badge [nzCount]="notify.unread()" [nzOverflowCount]="99" nzSize="small" [nzDot]="false">
        <button nz-button nzType="text" [aria-label]="'notify.bell' | t" [title]="'notify.bell' | t">
          <span nz-icon nzType="bell"></span>
        </button>
      </nz-badge>
    </a>
    <nz-dropdown-menu #bellMenu="nzDropdownMenu">
      <div class="bell-panel">
        <div class="bell-head">
          <span>{{ 'notify.recent' | t }}</span>
          <a routerLink="/notify" class="bell-all">{{ 'notify.viewAll' | t }}</a>
        </div>
        @if (notify.recentItems().length) {
          <ul class="bell-list">
            @for (item of notify.recentItems(); track item.id) {
              <li class="bell-item" [class.unread]="!item.read" (click)="read(item)">
                <div class="bell-title">
                  <nz-tag [nzColor]="levelColor(item.level)">{{ item.level || 'Info' }}</nz-tag>
                  <span>{{ item.title || ('notify.noSubject' | t) }}</span>
                </div>
                <div class="bell-meta">
                  <span>{{ item.category }}</span>
                  <span>{{ item.createTime | slice: 0:16 }}</span>
                </div>
              </li>
            }
          </ul>
        } @else {
          <nz-empty [nzNotFoundContent]="'notify.noUnread' | t"></nz-empty>
        }
        <div class="bell-foot">
          <a routerLink="/notify">{{ 'nav.notify' | t }}</a>
          <a routerLink="/profile/security">{{ 'notify.preferences' | t }}</a>
        </div>
      </div>
    </nz-dropdown-menu>
  `,
  styles: [
    `
      .bell {
        display: inline-flex;
        align-items: center;
      }
      .bell-panel {
        width: 340px;
      }
      .bell-head,
      .bell-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--sp-2) var(--sp-3);
        font-weight: 600;
      }
      .bell-foot {
        font-weight: normal;
        font-size: var(--fs-caption);
        border-top: 1px solid var(--border);
      }
      .bell-all {
        font-weight: normal;
        font-size: var(--fs-caption);
      }
      .bell-list {
        list-style: none;
        margin: 0;
        padding: 0;
        max-height: 360px;
        overflow-y: auto;
      }
      .bell-item {
        padding: var(--sp-2) var(--sp-3);
        border-top: 1px solid var(--border);
        cursor: pointer;
      }
      .bell-item:hover {
        background: var(--bg-fill-2);
      }
      .bell-item.unread .bell-title span {
        font-weight: 600;
      }
      .bell-title {
        display: flex;
        align-items: center;
        gap: var(--sp-1);
        overflow: hidden;
      }
      .bell-title span:last-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .bell-meta {
        margin-top: 2px;
        display: flex;
        justify-content: space-between;
        font-size: var(--fs-caption);
        color: var(--text-3);
      }
    `,
  ],
})
export class NotifyBellComponent implements OnInit {
  constructor(public notify: NotifyService) {}

  ngOnInit() {
    void this.notify.count().catch(() => undefined);
  }

  onVisible(visible: boolean) {
    if (visible) void this.notify.recent(8).catch(() => undefined);
  }

  levelColor(level: string): string {
    return notifyLevelColor(level);
  }

  async read(item: NotificationItem) {
    if (item.read) return;
    try {
      await this.notify.markRead(item.id, item.bizId);
      item.read = true;
      this.notify.recentItems.update((list) => list.map((row) => (row.id === item.id ? { ...row, read: true } : row)));
    } catch {
      /* 铃铛内静默失败，消息中心会展示完整错误 */
    }
  }
}
