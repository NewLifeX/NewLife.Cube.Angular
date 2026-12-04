import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import { Router, RouterLink } from '@angular/router';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSpaceModule } from 'ng-zorro-antd/space';
import { NzMessageService } from 'ng-zorro-antd/message';
import type { BindsResult, LoginConfig, UserBind, UserInfo } from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { UserService } from '../../services/user.service';
import { AiService } from '../../services/ai.service';
import { validateChangePassword, type PasswordSecurity } from '../../utils/password';

@Component({
  selector: 'app-security',
  standalone: true,
  imports: [
    FormsModule,
    CdkTextareaAutosize,
    RouterLink,
    NzCardModule,
    NzDescriptionsModule,
    NzFormModule,
    NzInputModule,
    NzButtonModule,
    NzSelectModule,
    NzAlertModule,
    NzTagModule,
    NzTableModule,
    NzModalModule,
    NzPopconfirmModule,
    NzDividerModule,
    NzGridModule,
    NzIconModule,
    NzSpinModule,
    NzSpaceModule
  ],
  template: `
    <nz-spin [nzSpinning]="loading">
      <div class="security-page">
        <nz-card nzTitle="账号安全">
          <div nz-card-extra><a nz-button routerLink="/profile">个人资料</a></div>
          <nz-descriptions nzBordered [nzColumn]="2">
            <nz-descriptions-item nzTitle="用户名">{{ profile?.name || '-' }}</nz-descriptions-item>
            <nz-descriptions-item nzTitle="角色">{{ profile?.roleName || '-' }}</nz-descriptions-item>
            <nz-descriptions-item nzTitle="邮箱">
              {{ profile?.mail || '未绑定' }}
              @if (profile?.mail) {
                <nz-tag [nzColor]="profile!.mailVerified ? 'success' : 'warning'">
                  {{ profile!.mailVerified ? '已验证' : '未验证' }}
                </nz-tag>
              }
            </nz-descriptions-item>
            <nz-descriptions-item nzTitle="手机">
              {{ profile?.mobile || '未绑定' }}
              @if (profile?.mobile) {
                <nz-tag [nzColor]="profile!.mobileVerified ? 'success' : 'warning'">
                  {{ profile!.mobileVerified ? '已验证' : '未验证' }}
                </nz-tag>
              }
            </nz-descriptions-item>
          </nz-descriptions>

          <nz-divider nzText="验证 / 更换联系方式" nzOrientation="left"></nz-divider>
          <form nz-form nzLayout="inline">
            <nz-form-item>
              <nz-form-label>渠道</nz-form-label>
              <nz-form-control>
                <nz-select [(ngModel)]="contactChannel" name="contactChannel" style="width: 110px">
                  <nz-option nzValue="mail" nzLabel="邮箱"></nz-option>
                  <nz-option nzValue="sms" nzLabel="手机"></nz-option>
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>新账号</nz-form-label>
              <nz-form-control>
                <input nz-input [(ngModel)]="contactAccount" name="contactAccount" placeholder="请输入邮箱或手机号" style="width: 220px" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>验证码</nz-form-label>
              <nz-form-control>
                <div class="inline-code">
                  <input nz-input [(ngModel)]="contactCode" name="contactCode" placeholder="验证码" style="width: 120px" />
                  <button nz-button type="button" [disabled]="contactCountdown > 0" (click)="sendContactCode()">
                    {{ contactCountdown > 0 ? contactCountdown + 's' : '获取验证码' }}
                  </button>
                </div>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <button nz-button nzType="primary" [nzLoading]="verifying" (click)="verifyContact()">提交验证</button>
            </nz-form-item>
          </form>
        </nz-card>

        <nz-card nzTitle="修改密码">
          @if (passwordError) {
            <nz-alert nzType="error" [nzMessage]="passwordError" nzShowIcon style="margin-bottom: 12px"></nz-alert>
          }
          <form nz-form nzLayout="vertical">
            <div nz-row [nzGutter]="16">
              <div nz-col [nzXs]="24" [nzSm]="8">
                <nz-form-item>
                  <nz-form-label>原密码</nz-form-label>
                  <nz-form-control>
                    <input nz-input type="password" [(ngModel)]="passwordForm.oldPassword" name="oldPassword" placeholder="SSO 登录可留空" />
                  </nz-form-control>
                </nz-form-item>
              </div>
              <div nz-col [nzXs]="24" [nzSm]="8">
                <nz-form-item>
                  <nz-form-label>新密码</nz-form-label>
                  <nz-form-control>
                    <input nz-input type="password" [(ngModel)]="passwordForm.newPassword" name="newPassword" />
                  </nz-form-control>
                </nz-form-item>
              </div>
              <div nz-col [nzXs]="24" [nzSm]="8">
                <nz-form-item>
                  <nz-form-label>确认新密码</nz-form-label>
                  <nz-form-control>
                    <input nz-input type="password" [(ngModel)]="passwordForm.newPassword2" name="newPassword2" />
                  </nz-form-control>
                </nz-form-item>
              </div>
            </div>
            <button nz-button nzType="primary" [nzLoading]="changing" (click)="changePassword()">修改密码</button>
          </form>
        </nz-card>

        <nz-card nzTitle="二步验证（MFA）">
          <nz-space nzDirection="vertical" style="width: 100%">
            @if (!mfaAvailable) {
              <nz-alert nzType="info" nzMessage="站点未开放二步验证" nzShowIcon></nz-alert>
            } @else {
              <div class="security-row">
                <span>状态：</span>
                <nz-tag [nzColor]="mfaEnabled ? 'success' : 'default'">{{ mfaEnabled ? '已开启' : '未开启' }}</nz-tag>
                @if (!mfaEnabled) {
                  <button nz-button nzType="primary" nzSize="small" [nzLoading]="mfaLoading" (click)="startMfaSetup()">启用</button>
                } @else {
                  <button nz-button nzType="primary" nzDanger nzSize="small" (click)="mfaDisableVisible = true">禁用</button>
                }
              </div>
            }
          </nz-space>
        </nz-card>

        <nz-card nzTitle="第三方账号绑定">
          @if (!binds?.connects?.length) {
            <p class="muted">暂无已绑定账号</p>
          } @else {
            <nz-table [nzData]="binds!.connects!" nzSize="small" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>平台</th>
                  <th>昵称</th>
                  <th>绑定时间</th>
                  <th nzWidth="90px">操作</th>
                </tr>
              </thead>
              <tbody>
                @for (row of binds!.connects!; track row.id ?? row.provider) {
                  <tr>
                    <td>{{ row.provider }}</td>
                    <td>{{ row.nickName || '-' }}</td>
                    <td>{{ row.createTime || '-' }}</td>
                    <td>
                      <button nz-button nzType="link" nzDanger nzSize="small" nz-popconfirm nzPopconfirmTitle="确认解绑该第三方账号？" (nzOnConfirm)="unbind(row)">解绑</button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @if (binds?.oAuthItems?.length) {
            <div class="bind-platforms">
              <span class="muted">可绑定平台：</span>
              @for (item of binds!.oAuthItems!; track item.name) {
                <a nz-button nzSize="small" [href]="bindUrl(item.name)" target="_self">
                  <span nz-icon nzType="link"></span>{{ item.nickName || item.name }}
                </a>
              }
            </div>
          }
        </nz-card>

        <nz-card nzTitle="注销账号" class="danger-card">
          <nz-alert nzType="error" nzMessage="注销账号不可恢复：账号将被禁用，个性化数据将被清空" nzShowIcon></nz-alert>
          <button nz-button nzType="primary" nzDanger style="margin-top: 12px" [nzLoading]="closing" (click)="closeVisible = true">注销账号</button>
        </nz-card>
      </div>
    </nz-spin>

    <nz-modal [(nzVisible)]="mfaSetupVisible" nzTitle="启用二步验证" [nzFooter]="null" [nzWidth]="520">
      <ng-container *nzModalContent>
        <nz-alert nzType="info" nzMessage="使用 Authenticator App 扫描或手动录入密钥后，输入第一个验证码完成启用" nzShowIcon style="margin-bottom: 12px"></nz-alert>
        @if (mfaQrCodeUri) {
          <p class="muted">二维码 URI</p>
          <textarea nz-input cdkTextareaAutosize [cdkAutosizeMinRows]="2" [ngModel]="mfaQrCodeUri" name="mfaUri" readonly></textarea>
        }
        <p class="muted">密钥：<strong>{{ mfaSecret }}</strong></p>
        <input nz-input [(ngModel)]="mfaCode" name="mfaCode" placeholder="请输入 6 位验证码" style="margin-bottom: 12px" />
        <div class="modal-actions">
          <button nz-button nzType="primary" [nzLoading]="mfaActivating" (click)="activateMfa()">确认启用</button>
          <button nz-button (click)="mfaSetupVisible = false">取消</button>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal [(nzVisible)]="mfaDisableVisible" nzTitle="禁用二步验证" [nzOkLoading]="mfaDisabling" (nzOnOk)="disableMfa()" [nzWidth]="440">
      <ng-container *nzModalContent>
        <p class="muted">请输入当前验证码确认禁用</p>
        <input nz-input [(ngModel)]="mfaCode" name="mfaDisableCode" placeholder="请输入当前验证码" />
      </ng-container>
    </nz-modal>

    <nz-modal [(nzVisible)]="closeVisible" nzTitle="注销账号" [nzOkDanger]="true" nzOkText="永久注销"
      [nzOkLoading]="closing" [nzOkDisabled]="!canCloseAccount" (nzOnOk)="closeAccount()" [nzWidth]="480">
      <ng-container *nzModalContent>
        <nz-alert nzType="error" nzMessage="此操作不可恢复，请输入登录名确认" nzShowIcon style="margin-bottom: 12px"></nz-alert>
        <p class="muted">当前账号：<strong>{{ profile?.name || userService.displayName() || '-' }}</strong></p>
        <input nz-input [(ngModel)]="closeConfirm" placeholder="请输入登录名以确认" autocomplete="off" />
      </ng-container>
    </nz-modal>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .security-page {
        display: flex;
        flex-direction: column;
        gap: 16px;
        max-width: 1100px;
        margin: 0 auto;
      }
      .inline-code {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .security-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .bind-platforms {
        margin-top: 8px;
      }
      .muted {
        color: var(--cube-text-secondary);
      }
      .modal-actions {
        display: flex;
        gap: 8px;
      }
    `,
  ],
})
export class SecurityComponent implements OnInit, OnDestroy {
  loading = false;
  profile: UserInfo | null = null;
  config: LoginConfig | null = null;
  binds: BindsResult | null = null;

  contactChannel: 'mail' | 'sms' = 'mail';
  contactAccount = '';
  contactCode = '';
  contactCountdown = 0;
  verifying = false;

  passwordForm = { oldPassword: '', newPassword: '', newPassword2: '' };
  passwordError = '';
  changing = false;

  mfaAvailable = false;
  mfaEnabled = false;
  mfaSetupVisible = false;
  mfaDisableVisible = false;
  mfaSecret = '';
  mfaQrCodeUri = '';
  mfaCode = '';
  mfaActivating = false;
  mfaDisabling = false;
  mfaLoading = false;

  closing = false;
  closeVisible = false;
  closeConfirm = '';
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private api: ApiService,
    private userService: UserService,
    private ai: AiService,
    private message: NzMessageService,
    private router: Router,
  ) {}

  /** 注销需输入登录名确认 */
  get canCloseAccount(): boolean {
    if (!this.closeConfirm.trim()) return false;
    const name = (this.profile?.name || this.userService.user()?.name || '').trim();
    return !!name && this.closeConfirm.trim().toLowerCase() === name.toLowerCase();
  }

  async ngOnInit() {
    this.ai.resetPageContext();
    await this.load();
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private get security(): PasswordSecurity | null {
    return (this.config?.security as PasswordSecurity | undefined) ?? null;
  }

  private async load() {
    this.loading = true;
    try {
      const [profileRes, configRes, bindsRes, statusRes] = await Promise.all([
        this.api.user.profile(),
        this.api.user.getLoginConfig().catch(() => null),
        this.api.user.binds().catch(() => null),
        this.api.user.mfaStatus().catch(() => null),
      ]);
      this.profile = profileRes.data ?? this.userService.user();
      this.config = configRes?.data ?? null;
      this.binds = bindsRes?.data ?? null;
      this.mfaAvailable = statusRes?.data?.available ?? this.config?.security?.mfaAvailable ?? false;
      this.mfaEnabled = statusRes?.data?.enabled ?? false;
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '安全信息加载失败');
    } finally {
      this.loading = false;
    }
  }

  async sendContactCode() {
    if (!this.contactAccount.trim()) {
      this.message.warning('请输入邮箱或手机号');
      return;
    }
    try {
      const res = await this.api.user.sendCode({
        channel: this.contactChannel === 'mail' ? 'Mail' : 'Sms',
        username: this.contactAccount.trim(),
        action: 'bind',
      });
      if (res.code !== 0) {
        this.message.error(res.message || '发送失败');
        return;
      }
      this.message.success('验证码已发送');
      this.contactCountdown = 60;
      if (this.timer) clearInterval(this.timer);
      this.timer = setInterval(() => {
        this.contactCountdown -= 1;
        if (this.contactCountdown <= 0 && this.timer) clearInterval(this.timer);
      }, 1000);
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '发送失败');
    }
  }

  async verifyContact() {
    if (!this.contactAccount.trim() || !this.contactCode.trim()) {
      this.message.warning('请输入新账号与验证码');
      return;
    }
    this.verifying = true;
    try {
      const res = await this.api.user.verifyContact({
        channel: this.contactChannel,
        account: this.contactAccount.trim(),
        code: this.contactCode.trim(),
      });
      if (res.code === 0) {
        this.message.success('验证成功');
        await this.userService.fetchUserInfo();
        await this.load();
      } else {
        this.message.error(res.message || '验证失败');
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '验证失败');
    } finally {
      this.verifying = false;
    }
  }

  async changePassword() {
    this.passwordError = '';
    const errors = validateChangePassword(
      this.passwordForm.newPassword,
      this.passwordForm.newPassword2,
      this.security,
    );
    if (errors.newPassword || errors.newPassword2) {
      this.passwordError = errors.newPassword || errors.newPassword2 || '';
      return;
    }
    this.changing = true;
    try {
      const res = await this.api.user.changePassword({ ...this.passwordForm });
      if (res.code === 0) {
        this.message.success('密码已修改');
        this.passwordForm = { oldPassword: '', newPassword: '', newPassword2: '' };
      } else {
        this.passwordError = res.message || '修改失败';
      }
    } catch (error) {
      this.passwordError = error instanceof Error ? error.message : '修改失败';
    } finally {
      this.changing = false;
    }
  }

  async startMfaSetup() {
    this.mfaLoading = true;
    try {
      const res = await this.api.user.mfaSetup();
      if (res.data) {
        this.mfaSecret = res.data.secret;
        this.mfaQrCodeUri = res.data.qrCodeUri;
        this.mfaCode = '';
        this.mfaSetupVisible = true;
      } else {
        this.message.error(res.message || '初始化失败');
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '初始化失败');
    } finally {
      this.mfaLoading = false;
    }
  }

  async activateMfa() {
    if (!this.mfaCode.trim()) {
      this.message.warning('请输入验证码');
      return;
    }
    this.mfaActivating = true;
    try {
      const res = await this.api.user.mfaActivate(this.mfaCode.trim());
      if (res.code === 0) {
        this.message.success(`已启用二步验证，备用码：${(res.data?.backupCodes ?? []).join(' ')}`);
        this.mfaEnabled = true;
        this.mfaSetupVisible = false;
      } else {
        this.message.error(res.message || '验证失败');
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '验证失败');
    } finally {
      this.mfaActivating = false;
    }
  }

  async disableMfa() {
    if (!this.mfaCode.trim()) {
      this.message.warning('请输入验证码');
      return;
    }
    this.mfaDisabling = true;
    try {
      const res = await this.api.user.mfaDisable(this.mfaCode.trim());
      if (res.code === 0) {
        this.message.success('已禁用二步验证');
        this.mfaEnabled = false;
        this.mfaDisableVisible = false;
        this.mfaCode = '';
      } else {
        this.message.error(res.message || '禁用失败');
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '禁用失败');
    } finally {
      this.mfaDisabling = false;
    }
  }

  async unbind(row: UserBind) {
    if (!row.provider) return;
    try {
      const res = await this.api.user.unbind(row.provider);
      if (res.code === 0) {
        this.message.success('已解绑');
        this.binds = (await this.api.user.binds()).data ?? this.binds;
      } else {
        this.message.error(res.message || '解绑失败');
      }
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '解绑失败');
    }
  }

  /** 绑定第三方：跳 SSO 登录，回跳安全中心 */
  bindUrl(provider?: string): string {
    const name = encodeURIComponent(provider ?? '');
    const back = encodeURIComponent(`${location.origin}/profile/security`);
    return `/Sso/Login/${name}?r=${back}`;
  }

  async closeAccount() {
    if (!this.canCloseAccount) {
      this.message.warning('请输入登录名确认注销');
      return;
    }
    this.closing = true;
    try {
      const res = await this.api.user.closeAccount();
      if (res.code !== 0) {
        this.message.error(res.message || '注销失败');
        return;
      }
      this.closeVisible = false;
      this.message.success('账号已注销');
      await this.userService.logout();
      await this.router.navigate(['/login']);
    } catch (error) {
      this.message.error(error instanceof Error ? error.message : '注销失败');
    } finally {
      this.closing = false;
    }
  }
}
