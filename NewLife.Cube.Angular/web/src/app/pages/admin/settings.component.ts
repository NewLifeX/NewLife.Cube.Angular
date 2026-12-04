import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import type { DataField, PageMeta } from '@newlifex/cube';
import { validateRequiredFields } from '@newlifex/cube';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzMessageService } from 'ng-zorro-antd/message';
import { FieldInputComponent } from '../../components/field-input.component';
import { AdminService, SETTING_SECTIONS, type SettingSection } from '../../services/admin.service';
import { resolveError } from '../../utils/http';
import { I18nService } from '../../services/i18n.service';
import { TranslatePipe } from '../../utils/translate.pipe';

/**
 * 设置中心（H-04）。
 *
 * 5 个单对象配置（核心/魔方/系统/短信/邮件）内嵌渲染，4 个列表型配置给出入口跳转。
 * 单对象保存走 `PUT {path}`，必填校验与字段说明复用通用表单规则。
 */
@Component({
  selector: 'app-admin-settings',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzFormModule,
    NzGridModule,
    NzIconModule,
    NzSpinModule,
    FieldInputComponent,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'settings.title' | t }}</h1>
          <p class="page-subtitle">{{ 'settings.subtitle' | t: sections.length }}</p>
        </div>
        <div class="page-actions">
          <a nz-button routerLink="/admin/files">{{ 'file.title' | t }}</a>
          <a nz-button routerLink="/admin/tools">{{ 'tools.title' | t }}</a>
        </div>
      </div>

      <div class="settings-layout">
        <nz-card nzSize="small" [nzTitle]="'settings.category' | t">
          <ul class="section-list">
            @for (item of sections; track item.key) {
              <li [class.active]="item.key === section.key" (click)="open(item.key)">
                <span nz-icon [nzType]="item.icon"></span>
                <div>
                  <div>{{ item.titleKey | t }}</div>
                  <div class="muted section-desc">{{ item.descriptionKey | t }}</div>
                </div>
              </li>
            }
          </ul>
        </nz-card>

        <nz-card nzSize="small" [nzTitle]="section.titleKey | t">
          @if (!section.config) {
            <nz-empty [nzNotFoundContent]="'settings.listOnly' | t: (section.titleKey | t)">
              <div style="margin-top: 12px">
                <a nz-button nzType="primary" [routerLink]="section.path">{{ 'settings.open' | t: (section.titleKey | t) }}</a>
              </div>
            </nz-empty>
          } @else {
            <div nz-card-extra>
              <button nz-button nzType="primary" [nzLoading]="saving" (click)="save()">{{ 'common.save' | t }}</button>
            </div>

            @if (errorMessage) {
              <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 12px"></nz-alert>
            }

            <nz-spin [nzSpinning]="loading">
              @if (fields.length) {
                <form nz-form nzLayout="vertical">
                  @for (group of groups; track group.titleKey || group.title) {
                    <div class="setting-group">
                      <h3 class="section-title">{{ group.titleKey ? (group.titleKey | t) : group.title }}</h3>
                      <div nz-row [nzGutter]="[16, 0]">
                        @for (field of group.fields; track field.name) {
                          <div nz-col [nzXs]="24" [nzMd]="isWide(field) ? 24 : 12">
                            <nz-form-item>
                              <nz-form-label [nzRequired]="!!field.required">{{ field.displayName || field.name }}</nz-form-label>
                              <nz-form-control>
                                <app-field-input
                                  [field]="field"
                                  [value]="model[field.name]"
                                  (valueChange)="model[field.name] = $event"
                                ></app-field-input>
                                @if (field.description) {
                                  <div class="field-hint">{{ field.description }}</div>
                                }
                                @if (errors[field.name]) {
                                  <div class="field-error">{{ errors[field.name] }}</div>
                                }
                              </nz-form-control>
                            </nz-form-item>
                          </div>
                        }
                      </div>
                    </div>
                  }
                </form>
              } @else if (!loading) {
                <nz-empty [nzNotFoundContent]="'settings.noFields' | t"></nz-empty>
              }
            </nz-spin>
          }
        </nz-card>
      </div>
    </div>
  `,
  styles: [
    `
      .settings-layout {
        display: grid;
        grid-template-columns: 260px minmax(0, 1fr);
        gap: var(--sp-3);
        align-items: start;
      }
      .section-list {
        list-style: none;
        margin: 0;
        padding: 0;
      }
      .section-list li {
        display: flex;
        gap: var(--sp-2);
        padding: var(--sp-2);
        border-radius: var(--radius);
        cursor: pointer;
      }
      .section-list li:hover {
        background: var(--bg-fill-2);
      }
      .section-list li.active {
        background: var(--brand-bg);
        color: var(--brand);
      }
      .section-desc {
        font-size: var(--fs-caption);
      }
      .setting-group {
        margin-bottom: var(--sp-4);
      }
      .field-hint {
        margin-top: var(--sp-1);
        font-size: var(--fs-caption);
        color: var(--text-3);
      }
      .field-error {
        margin-top: var(--sp-1);
        font-size: var(--fs-caption);
        color: var(--danger);
      }
      @media (max-width: 991px) {
        .settings-layout {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class SettingsComponent implements OnInit {
  sections = SETTING_SECTIONS;
  section: SettingSection = SETTING_SECTIONS[0];
  fields: DataField[] = [];
  groups: { title: string; titleKey?: string; fields: DataField[] }[] = [];
  model: Record<string, unknown> = {};
  errors: Record<string, string> = {};
  loading = false;
  saving = false;
  errorMessage = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private admin: AdminService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  ngOnInit() {
    this.route.paramMap.subscribe((params) => {
      const key = params.get('section') ?? 'core';
      const hit = this.sections.find((item) => item.key === key) ?? this.sections[0];
      this.section = hit;
      if (hit.config) void this.load();
    });
  }

  open(key: string) {
    void this.router.navigate(['/admin/settings', key]);
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    this.errors = {};
    try {
      const meta: PageMeta = await this.admin.settingsMeta(this.section.path);
      const form = meta.editForm?.length ? meta.editForm : (meta.addForm ?? []);
      this.fields = form;
      const groupBy = (meta.ui?.['groupBy'] as 'category' | 'flat' | undefined) ?? 'category';
      this.groups = this.admin.groupFields(form, groupBy === 'flat' ? 'flat' : 'category');
      this.model = this.section.entityConfig
        ? await this.admin.settingsEntity(this.section.path)
        : await this.admin.settingsValue(this.section.path);
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.i18n.t('list.configLoadFailed');
    } finally {
      this.loading = false;
    }
  }

  isWide(field: DataField): boolean {
    const typeName = (field.typeName ?? '').toLowerCase();
    const itemType = (field.itemType ?? '').toLowerCase();
    return typeName === 'string' && ((field.length ?? 0) > 200 || (field.length ?? 0) < 0) || /html|markdown|json/.test(itemType);
  }

  async save() {
    const invalid = validateRequiredFields(this.fields, this.model);
    this.errors = {};
    if (invalid.length) {
      for (const item of invalid) this.errors[item.name] = item.message;
      this.message.warning(invalid.map((item) => item.message).join('；'));
      return;
    }
    this.saving = true;
    try {
      if (this.section.entityConfig) await this.admin.saveSettingsEntity(this.section.path, this.model);
      else await this.admin.saveSettings(this.section.path, this.model);
      this.message.success(this.i18n.t('common.saveSuccess'));
    } catch (error) {
      const resolved = resolveError(error);
      if (resolved.fieldErrors.length) {
        for (const item of resolved.fieldErrors) this.errors[item.field] = item.message;
      }
      this.message.error(resolved.message || this.i18n.t('common.saveFailed'));
    } finally {
      this.saving = false;
    }
  }
}
