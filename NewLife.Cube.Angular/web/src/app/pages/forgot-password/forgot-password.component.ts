import { Component, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { ApiService } from '../../services/api.service';
import { I18nService } from '../../services/i18n.service';
import { validateResetPassword, type ResetPasswordForm } from '../../utils/forgot-password';
import { TranslatePipe } from '../../utils/translate.pipe';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzInputModule,
    NzRadioModule,  
    TranslatePipe,
  ],
  template: `
    <div class="forgot-wrap">
      <nz-card [nzTitle]="'forgot.title' | t" [nzBordered]="false" class="forgot-card">
        @if (step === 'input') {
          <form nz-form (ngSubmit)="onSendCode()">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'forgot.username' | t }}</nz-form-label>
              <nz-form-control [nzErrorTip]="errors.username">
                <input nz-input name="username" [(ngModel)]="form.username" [placeholder]="'forgot.usernamePlaceholder' | t"
                  (ngModelChange)="onAccountChange($event)" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'forgot.channel' | t }}</nz-form-label>
              <nz-form-control>
                <nz-radio-group [(ngModel)]="form.channel" name="channel">
                  <label nz-radio nzValue="Sms">{{ 'forgot.sms' | t }}</label>
                  <label nz-radio nzValue="Mail">{{ 'common.email' | t }}</label>
                </nz-radio-group>
              </nz-form-control>
            </nz-form-item>
            @if (error) {
              <nz-alert nzType="error" [nzMessage]="error" nzShowIcon class="mb12"></nz-alert>
            }
            <button nz-button nzType="primary" nzBlock [nzLoading]="sending">{{ 'common.sendCode' | t }}</button>
          </form>
        }

        @if (step === 'verify') {
          <form nz-form (ngSubmit)="onConfirmReset()">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'common.code' | t }}</nz-form-label>
              <nz-form-control [nzErrorTip]="errors.code">
                <input nz-input name="code" [(ngModel)]="form.code" [placeholder]="'login.captchaPlaceholder' | t" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'common.newPassword' | t }}</nz-form-label>
              <nz-form-control [nzErrorTip]="errors.newPassword">
                <input nz-input type="password" name="newPassword" [(ngModel)]="form.newPassword" [placeholder]="'forgot.newPasswordPlaceholder' | t" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'common.confirmPassword' | t }}</nz-form-label>
              <nz-form-control [nzErrorTip]="errors.confirmPassword">
                <input nz-input type="password" name="confirmPassword" [(ngModel)]="form.confirmPassword" [placeholder]="'forgot.confirmPlaceholder' | t" />
              </nz-form-control>
            </nz-form-item>
            @if (error) {
              <nz-alert nzType="error" [nzMessage]="error" nzShowIcon class="mb12"></nz-alert>
            }
            <button nz-button nzType="primary" nzBlock [nzLoading]="submitting">{{ 'forgot.submit' | t }}</button>
          </form>
        }

        <div class="forgot-back">
          <button nz-button nzType="link" type="button" (click)="onBack()">
            {{ step === 'input' ? ('register.backLogin' | t) : ('forgot.prev' | t) }}
          </button>
        </div>
      </nz-card>
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .forgot-wrap { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #f5f5f5; }
    .forgot-card { width: 440px; }
    .forgot-back { text-align: center; margin-top: 12px; }
    .mb12 { margin-bottom: 12px; }
  `],
})
export class ForgotPasswordComponent {
  step: 'input' | 'verify' = 'input';
  sending = false;
  submitting = false;
  error = '';
  errors: Partial<Record<keyof ResetPasswordForm, string>> = {};

  form: ResetPasswordForm = {
    username: '',
    channel: 'Sms',
    code: '',
    newPassword: '',
    confirmPassword: '',
  };

  constructor(
    private api: ApiService,
    private message: NzMessageService,
    private router: Router,
    private i18n: I18nService,
  ) {}

  onBack() {
    if (this.step === 'input') {
      this.router.navigate(['/login']);
      return;
    }
    this.step = 'input';
  }

  private clearErrors() {
    this.errors = {};
    this.error = '';
  }

  private async sendCode() {
    this.sending = true;
    try {
      await this.api.user.sendCode({ channel: this.form.channel, username: this.form.username, action: 'reset' });
      this.step = 'verify';
      this.message.success(this.i18n.t('forgot.msgCodeSent'));
    } catch (e: any) {
      this.error = e?.message ?? this.i18n.t('forgot.errSendFailed');
    } finally {
      this.sending = false;
    }
  }

  onAccountChange(value: string) {
    const text = (value ?? '').trim();
    if (/^1\d{10}$/.test(text)) this.form.channel = 'Sms';
    else if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(text)) this.form.channel = 'Mail';
  }

  async onSendCode() {
    this.clearErrors();
    if (!this.form.username) {
      this.errors = { username: this.i18n.t('forgot.errUsername') };
      return;
    }
    await this.sendCode();
  }

  async onConfirmReset() {
    this.clearErrors();
    const failed = validateResetPassword(this.form, this.i18n.lang());
    if (failed) {
      this.errors = { [failed[0]]: failed[1] };
      return;
    }

    this.submitting = true;
    try {
      await this.api.user.resetPassword({
        username: this.form.username,
        code: this.form.code,
        newPassword: this.form.newPassword,
        confirmPassword: this.form.confirmPassword,
      });
      this.message.success(this.i18n.t('forgot.msgSuccess'));
      this.router.navigate(['/login']);
    } catch (e: any) {
      this.error = e?.message ?? this.i18n.t('forgot.errResetFailed');
    } finally {
      this.submitting = false;
    }
  }
}
