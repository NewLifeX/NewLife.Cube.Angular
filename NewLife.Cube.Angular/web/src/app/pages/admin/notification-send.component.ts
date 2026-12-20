import { ChangeDetectionStrategy, Component } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzMessageService } from 'ng-zorro-antd/message';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { resolveError } from '../../utils/http';
import { TranslatePipe } from '../../utils/translate.pipe';
import { UserSearchSelectComponent } from '../../components/user-search-select.component';

/**
 * 通知发送（H-06）：标题/内容必填，至少一个渠道，收件用户可选。
 */
@Component({
  selector: 'app-notification-send',
  standalone: true,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzFormModule,
    NzInputModule,
    NzSelectModule,
    TranslatePipe,
    UserSearchSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'notificationSend.title' | t }}</h1>
          <p class="page-subtitle">{{ 'notificationSend.subtitle' | t }}</p>
        </div>
      </div>

      <nz-card nzSize="small">
        <form nz-form nzLayout="vertical" class="send-form" (ngSubmit)="send()">
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'notificationSend.subject' | t }}</nz-form-label>
            <nz-form-control>
              <input nz-input [(ngModel)]="title" name="title" maxlength="100" [placeholder]="'notificationSend.subject' | t" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'notificationSend.content' | t }}</nz-form-label>
            <nz-form-control>
              <textarea nz-input rows="5" [(ngModel)]="content" name="content" maxlength="2000" [placeholder]="'notificationSend.content' | t"></textarea>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzNoColon="true">{{ 'notify.category' | t }}</nz-form-label>
            <nz-form-control>
              <nz-select [(ngModel)]="category" name="category" style="width: 100%">
                @for (item of categories; track item) {
                  <nz-option [nzValue]="item" [nzLabel]="'notify.category.' + item | t"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzNoColon="true">{{ 'notificationSend.level' | t }}</nz-form-label>
            <nz-form-control>
              <nz-select [(ngModel)]="level" name="level" style="width: 180px">
                @for (item of levels; track item) {
                  <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzNoColon="true">{{ 'notificationSend.userId' | t }}</nz-form-label>
            <nz-form-control>
              <app-user-search-select [value]="userId" (valueChange)="userId = $event ?? 0" [placeholder]="'notificationSend.userPlaceholder' | t"></app-user-search-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzNoColon="true">{{ 'notificationSend.channels' | t }}</nz-form-label>
            <nz-form-control>
              <div class="channels">
                @for (item of channelOptions; track item) {
                  <label nz-checkbox [ngModel]="channels.includes(item)" (ngModelChange)="toggleChannel(item, $event)" [name]="'channel-' + item">{{ item }}</label>
                }
              </div>
            </nz-form-control>
          </nz-form-item>
          @if (result) {
            <nz-alert [nzType]="resultType" [nzMessage]="result" nzShowIcon style="margin-bottom: 12px"></nz-alert>
          }
          <button nz-button nzType="primary" type="submit" [nzLoading]="sending" data-testid="notification-send-submit">
            {{ 'notificationSend.send' | t }}
          </button>
        </form>
      </nz-card>
    </div>
  `,
  styles: [
    `
      .send-form {
        max-width: 760px;
      }
      .channels {
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
      }
    `,
  ],
})
export class NotificationSendComponent {
  title = '';
  content = '';
  category = 'System';
  level = 'Info';
  userId = 0;
  channels: string[] = ['InApp'];
  sending = false;
  result = '';
  resultType: 'success' | 'error' = 'success';
  readonly categories = ['System', 'Business', 'Security', 'Task', 'Marketing'];
  readonly levels = ['Info', 'Success', 'Warning', 'Error', 'Urgent'];
  readonly channelOptions = ['InApp', 'Mail', 'Sms', 'AppPush'];

  constructor(
    private api: ApiService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  toggleChannel(channel: string, checked: boolean) {
    this.channels = checked
      ? [...new Set([...this.channels, channel])]
      : this.channels.filter((item) => item !== channel);
  }

  async send() {
    if (this.sending) return;
    this.result = '';
    if (!this.title.trim() || !this.content.trim() || !this.channels.length) {
      this.resultType = 'error';
      this.result = this.i18n.t('notificationSend.required');
      this.message.warning(this.result);
      return;
    }
    this.sending = true;
    try {
      const res = await this.api.api.client.post<{ code?: number; message?: string }>(
        '/api/Admin/NotificationSend/Send',
        {
          title: this.title.trim(),
          content: this.content.trim(),
          category: this.category,
          level: this.level,
          userIds: this.userId > 0 ? [this.userId] : undefined,
          channels: this.channels,
          bizId: `angular-${Date.now()}`,
        },
      );
      if (res.data?.code === 0) {
        this.resultType = 'success';
        this.result = this.i18n.t('notificationSend.success');
        this.message.success(this.result);
        this.title = '';
        this.content = '';
      } else {
        this.resultType = 'error';
        this.result = res.data?.message || this.i18n.t('notificationSend.failed');
        this.message.error(this.result);
      }
    } catch (error) {
      this.resultType = 'error';
      this.result = resolveError(error).message || this.i18n.t('notificationSend.failed');
      this.message.error(this.result);
    } finally {
      this.sending = false;
    }
  }
}
