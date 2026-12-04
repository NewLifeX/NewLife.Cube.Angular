import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, effect } from '@angular/core';

import { DatePipe } from '@angular/common';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { NotifyService } from '../../services/notify.service';
import { AppService } from '../../services/app.service';
import {
  NOTIFY_CATEGORIES,
  NOTIFY_CHANNELS,
  notifyCategoryIcon,
  notifyLevelColor,
  notifyTimeGroup,
  type NotificationItem,
} from '../../utils/notify';
import { formatDateTime } from '../../utils/format';
import { resolveError } from '../../utils/http';
import { sanitizeHtml } from '../../utils/sanitize';
import { TranslatePipe } from '../../utils/translate.pipe';

interface ChannelOption {
  value: string;
  label: string;
}

/**
 * 消息中心（F-01～F-04）。
 *
 * 三栏布局：分类 → 列表 → 详情；支持关键字/已读/时间筛选、全部已读、处理、删除、
 * 通知偏好矩阵、移动端设备注册/注销。实时流走一次性票据 SSE，断线自动重连并轮询兜底。
 */
@Component({
  selector: 'app-notify',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPaginationModule,
    NzPopconfirmModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    NzTooltipModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'nav.notify' | t }}</h1>
          <p class="page-subtitle">
            <span class="stream-dot" [class.online]="notify.online()"></span>
            {{ notify.online() ? ('notify.streamOnline' | t) : ('notify.streamOffline' | t) }} · {{ 'notify.unreadCount' | t: notify.unread() }}
          </p>
        </div>
        <div class="page-actions">
          <button nz-button (click)="refresh()" [nzLoading]="loading">
            <span nz-icon nzType="reload"></span>{{ 'register.captchaRefresh' | t }}</button>
          <button nz-button (click)="markAllRead()" [nzLoading]="markingAll">
            <span nz-icon nzType="check"></span>{{ 'notify.readAll' | t }}</button>
          <button nz-button (click)="openPreferences()">
            <span nz-icon nzType="setting"></span>{{ 'notify.preferences' | t }}</button>
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <div class="notify-layout">
        <nz-card nzSize="small" [nzTitle]="'common.category' | t">
          <ul class="category-list">
            <li [class.active]="!category" (click)="selectCategory('')">
              <span nz-icon nzType="notification"></span>{{ 'common.all' | t }}<span class="count">{{ total }}</span>
            </li>
            @for (item of categories; track item) {
              <li [class.active]="category === item" (click)="selectCategory(item)">
                <span nz-icon [nzType]="iconOf(item)"></span> {{ categoryLabel(item) }}
              </li>
            }
          </ul>
          <div class="device-box">
            <div class="muted">{{ 'notify.device' | t }}</div>
            <button nz-button nzSize="small" nzBlock type="button" (click)="registerDevice()">{{ 'notify.registerDevice' | t }}</button>
            <button nz-button nzSize="small" nzBlock type="button" (click)="unregisterDevice()">{{ 'notify.unregisterDevice' | t }}</button>
          </div>
        </nz-card>

        <nz-card nzSize="small">
          <div class="filter-row">
            <input nz-input [(ngModel)]="keyword" [placeholder]="'common.keyword' | t" (keyup.enter)="refresh()" />
            <nz-select [(ngModel)]="readFilter" (ngModelChange)="refresh()" style="width: 110px">
              <nz-option nzValue="" [nzLabel]="'common.all' | t"></nz-option>
              <nz-option nzValue="false" [nzLabel]="'notify.unreadOnly' | t"></nz-option>
              <nz-option nzValue="true" [nzLabel]="'notify.onlyRead' | t"></nz-option>
            </nz-select>
            <button nz-button type="button" (click)="refresh()"><span nz-icon nzType="search"></span></button>
          </div>

          <nz-spin [nzSpinning]="loading">
            <div class="notify-list">
              @for (item of items; track item.id) {
                <div class="notify-item" [class.unread]="!item.read" [class.active]="item.id === activeId" (click)="select(item)">
                  <p class="notify-title">
                    <span nz-icon [nzType]="iconOf(item.category)"></span>
                    {{ item.title || ('notify.noSubject' | t) }}
                  </p>
                  <div class="notify-meta">
                    <nz-tag [nzColor]="levelColor(item.level)">{{ item.level || 'Info' }}</nz-tag>
                    <span>{{ item.createTime | date: 'MM-dd HH:mm' }}</span>
                  </div>
                </div>
              }
              @if (!items.length && !loading) {
                <nz-empty [nzNotFoundContent]="'notify.empty' | t"></nz-empty>
              }
            </div>
          </nz-spin>

          @if (total > pageSize) {
            <nz-pagination
              [nzPageIndex]="pageIndex + 1"
              [nzPageSize]="pageSize"
              [nzTotal]="total"
              nzSize="small"
              style="margin-top: 12px; text-align: center"
              (nzPageIndexChange)="onPageChange($event)"
            ></nz-pagination>
          }
        </nz-card>

        <nz-card nzSize="small" [nzTitle]="'notify.detail' | t">
          @if (active) {
            <div class="notify-detail-head">
              <h3>{{ active.title }}</h3>
              <div class="notify-meta">
                <nz-tag [nzColor]="levelColor(active.level)">{{ active.level }}</nz-tag>
                <nz-tag>{{ categoryLabel(active.category) }}</nz-tag>
                <span>{{ active.createTime | date: 'yyyy-MM-dd HH:mm:ss' }}</span>
                @if (active.handled) {
                  <nz-tag nzColor="success">{{ 'notify.msgHandled' | t }}</nz-tag>
                }
              </div>
            </div>
            <div class="notify-content" [innerHTML]="activeContent"></div>
            <div class="notify-actions">
              @if (!active.read) {
                <button nz-button nzType="primary" nzSize="small" (click)="markRead(active)">{{ 'notify.markRead' | t }}</button>
              }
              @if (active.bizId && !active.handled) {
                <button nz-button nzSize="small" (click)="handleItem(active)">{{ 'notify.handle' | t }}</button>
              }
              @if (active.link) {
                <a nz-button nzSize="small" [href]="active.link" target="_blank" rel="noopener noreferrer">{{ 'notify.openLink' | t }}</a>
              }
              <button nz-button nzDanger nzSize="small" nz-popconfirm [nzPopconfirmTitle]="'notify.deleteConfirm' | t" (nzOnConfirm)="remove(active)">{{ 'permission.flagDelete' | t }}</button>
            </div>
          } @else {
            <nz-empty [nzNotFoundContent]="'notify.selectHint' | t"></nz-empty>
          }
        </nz-card>
      </div>
    </div>

    <nz-modal [(nzVisible)]="preferencesVisible" [nzTitle]="'notify.preferences' | t" [nzOkLoading]="savingPrefs" (nzOnOk)="savePreferences()" [nzWidth]="640">
      <ng-container *nzModalContent>
        <p class="muted">{{ 'notify.prefsHint' | t }}</p>
        <table class="pref-table">
          <thead>
            <tr>
              <th>{{ 'common.category' | t }}</th>
              @for (channel of channels; track channel.value) {
                <th>{{ channelLabel(channel.label) }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of preferenceRows; track row.category) {
              <tr>
                <td>{{ categoryLabel(row.category) }}</td>
                @for (channel of channels; track channel.value) {
                  <td>
                    <label
                      nz-checkbox
                      [ngModel]="row.channels.includes(channel.value)"
                      (ngModelChange)="toggleChannel(row, channel.value, $event)"
                    ></label>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </ng-container>
    </nz-modal>
  `,
  styles: [
    `
      .category-list {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .category-list li {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        padding: var(--sp-2) var(--sp-2);
        border-radius: var(--radius);
        cursor: pointer;
      }
      .category-list li:hover {
        background: var(--bg-fill-2);
      }
      .category-list li.active {
        background: var(--brand-bg);
        color: var(--brand);
      }
      .category-list .count {
        margin-left: auto;
        font-size: var(--fs-caption);
        color: var(--text-3);
      }
      .device-box {
        margin-top: var(--sp-4);
        display: grid;
        gap: var(--sp-2);
      }
      .filter-row {
        display: flex;
        gap: var(--sp-2);
        margin-bottom: var(--sp-2);
      }
      .notify-detail-head h3 {
        margin: 0 0 var(--sp-2);
      }
      .notify-actions {
        display: flex;
        gap: var(--sp-2);
        margin-top: var(--sp-3);
        padding-top: var(--sp-3);
        border-top: 1px solid var(--border);
      }
      .pref-table {
        width: 100%;
        border-collapse: collapse;
      }
      .pref-table th,
      .pref-table td {
        border: 1px solid var(--border);
        padding: var(--sp-2);
        text-align: center;
      }
      .pref-table th:first-child,
      .pref-table td:first-child {
        text-align: left;
      }
    `,
  ],
})
export class NotifyComponent implements OnInit, OnDestroy {
  categories = [...NOTIFY_CATEGORIES];
  channels: ChannelOption[] = NOTIFY_CHANNELS.map((item) => ({ value: item.value, label: item.key }));

  items: NotificationItem[] = [];
  total = 0;
  pageIndex = 0;
  pageSize = 20;
  loading = false;
  markingAll = false;
  errorMessage = '';

  category = '';
  keyword = '';
  readFilter: '' | 'true' | 'false' = '';

  active: NotificationItem | null = null;
  activeId = 0;
  activeContent: SafeHtml | null = null;

  preferencesVisible = false;
  savingPrefs = false;
  preferenceRows: { category: string; channels: string[] }[] = [];

  constructor(
    public notify: NotifyService,
    public appService: AppService,
    private message: NzMessageService,
    private sanitizer: DomSanitizer,
  ) {
    // 实时流由壳层统一维护，消息中心只消费最后一条事件
    effect(() => {
      const item = this.notify.lastEvent();
      if (!item) return;
      if (!this.category || item.category === this.category) {
        this.items = [item, ...this.items.filter((row) => row.id !== item.id)];
        this.total += 1;
      }
    });
  }

  ngOnInit() {
    void this.refresh();
    void this.notify.count().catch(() => undefined);
  }

  ngOnDestroy() {
    // 不关闭全局 SSE，铃铛仍在使用
  }

  async refresh() {
    this.loading = true;
    this.errorMessage = '';
    try {
      const page = await this.notify.list({
        pageIndex: this.pageIndex,
        pageSize: this.pageSize,
        category: this.category || undefined,
        read: this.readFilter === '' ? null : this.readFilter === 'true',
        key: this.keyword.trim() || undefined,
      });
      this.items = page.items;
      this.total = page.total;
      if (this.active && !this.items.some((item) => item.id === this.activeId)) {
        this.active = null;
        this.activeId = 0;
      }
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.appService.t('notify.errLoadFailed');
    } finally {
      this.loading = false;
    }
  }

  selectCategory(category: string) {
    this.category = category;
    this.pageIndex = 0;
    void this.refresh();
  }

  onPageChange(index: number) {
    this.pageIndex = index - 1;
    void this.refresh();
  }

  async select(item: NotificationItem) {
    this.activeId = item.id;
    this.active = item;
    this.setActiveContent(item.content);
    if (!item.read) await this.markRead(item);
    try {
      const detail = await this.notify.detail(item.id);
      if (detail) {
        this.active = detail;
        this.setActiveContent(detail.content);
      }
    } catch {
      /* 详情失败时保留列表内容 */
    }
  }

  private setActiveContent(content: string) {
    this.activeContent = this.sanitizer.bypassSecurityTrustHtml(sanitizeHtml(content ?? ''));
  }

  openPreferences() {
    this.preferencesVisible = true;
    void this.loadPreferences().catch((error) => {
      this.message.error(resolveError(error).message || this.appService.t('notify.errPrefsLoadFailed'));
      this.preferenceRows = this.categories.map((category) => ({
        category,
        channels: ['InApp', 'Mail', 'Sms', 'AppPush'],
      }));
    });
  }

  async markRead(item: NotificationItem) {
    try {
      await this.notify.markRead(item.id, item.bizId);
      item.read = true;
      this.active = { ...item };
      this.message.success(this.appService.t('notify.msgMarkedRead'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.appService.t('common.failed'));
    }
  }

  async markAllRead() {
    this.markingAll = true;
    try {
      await this.notify.markAllRead();
      for (const item of this.items) item.read = true;
      this.message.success(this.appService.t('notify.msgAllRead'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.appService.t('common.failed'));
    } finally {
      this.markingAll = false;
    }
  }

  async handleItem(item: NotificationItem) {
    try {
      await this.notify.handle(item.bizId);
      item.handled = true;
      this.active = { ...item };
      this.message.success(this.appService.t('notify.msgHandled'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.appService.t('notify.errHandleFailed'));
    }
  }

  async remove(item: NotificationItem) {
    try {
      await this.notify.remove(item.id);
      this.items = this.items.filter((row) => row.id !== item.id);
      this.total = Math.max(0, this.total - 1);
      if (this.activeId === item.id) {
        this.active = null;
        this.activeId = 0;
      }
      this.message.success(this.appService.t('notify.msgDeleted'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.appService.t('common.deleteFailed'));
    }
  }

  async savePreferences() {
    this.savingPrefs = true;
    try {
      for (const row of this.preferenceRows) {
        await this.notify.savePreference(row.category, row.channels.join(','));
      }
      this.message.success(this.appService.t('notify.msgPrefsSaved'));
      this.preferencesVisible = false;
    } catch (error) {
      this.message.error(resolveError(error).message || this.appService.t('common.saveFailed'));
    } finally {
      this.savingPrefs = false;
    }
  }

  toggleChannel(row: { category: string; channels: string[] }, channel: string, checked: boolean) {
    if (checked) {
      if (!row.channels.includes(channel)) row.channels.push(channel);
    } else {
      row.channels = row.channels.filter((item) => item !== channel);
    }
  }

  async registerDevice() {
    try {
      await this.notify.registerDevice();
      this.message.success(this.appService.t('notify.msgDeviceRegistered'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.appService.t('notify.errRegisterDevice'));
    }
  }

  async unregisterDevice() {
    try {
      await this.notify.unregisterDevice();
      this.message.success(this.appService.t('notify.msgDeviceUnregistered'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.appService.t('notify.errUnregisterDevice'));
    }
  }

  async loadPreferences() {
    const list = await this.notify.preferences();
    const byCategory = new Map(list.map((item) => [item.category, item.channels]));
    this.preferenceRows = this.categories.map((category) => ({
      category,
      channels: (byCategory.get(category) ?? 'InApp,Mail,Sms,AppPush').split(',').filter(Boolean),
    }));
  }

  iconOf(category: string): string {
    return notifyCategoryIcon(category);
  }

  levelColor(level: string): string {
    return notifyLevelColor(level);
  }

  categoryLabel(category: string): string {
    return this.appService.t(`notify.category.${category}`) || category;
  }

  channelLabel(key: string): string {
    return this.appService.t(key);
  }

  groupOf(item: NotificationItem): string {
    return notifyTimeGroup(item.createTime);
  }

  /** 打开偏好弹窗时补载数据 */
  get preferencesOpen(): boolean {
    return this.preferencesVisible;
  }

  /** 时间格式兜底（模板过滤器不覆盖时使用） */
  timeText(item: NotificationItem): string {
    return formatDateTime(item.createTime);
  }
}
