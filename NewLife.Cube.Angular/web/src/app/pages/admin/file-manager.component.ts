import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';

import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzMessageService } from 'ng-zorro-antd/message';
import { AdminService, type FileItem } from '../../services/admin.service';
import { I18nService } from '../../services/i18n.service';
import { resolveError } from '../../utils/http';
import { validateUpload } from '../../utils/sanitize';
import { TranslatePipe } from '../../utils/translate.pipe';
import {
  canCompressFile as canCompressFileOf,
  canDecompressFile as canDecompressFileOf,
  countFileKinds,
  fileKindIcon,
  fileKindOf,
  type FileKind,
} from '../../utils/file-kind';

/**
 * 文件管理（H-05）。
 *
 * 浏览/上传/下载/删除/压缩/解压/复制/移动，全部走 `/api/Admin/File/*` 现有端点。
 * 上传前做扩展名与 100MB 大小校验，目录穿越由后端拦截。
 */
@Component({
  selector: 'app-file-manager',
  standalone: true,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">{{ 'file.title' | t }}</h1>
          <p class="page-subtitle">{{ 'file.currentDir' | t }}<span class="mono">{{ path || '/' }}</span></p>
        </div>
        <div class="page-actions">
          <button nz-button (click)="load()" [nzLoading]="loading"><span nz-icon nzType="reload"></span>{{ 'register.captchaRefresh' | t }}</button>
          <button nz-button nzType="primary" type="button" (click)="uploadInput.click()" [nzLoading]="uploading">
            <span nz-icon nzType="upload"></span>{{ 'common.upload' | t }}</button>
          <button nz-button type="button" (click)="openMkdir()">
            <span nz-icon nzType="folder-add"></span>{{ 'file.newFolder' | t }}</button>
          <input #uploadInput type="file" class="hidden-input" (change)="onUpload($event)" />
          <button nz-button type="button" [disabled]="!clipboard" (click)="paste()">{{ 'admin.paste' | t }}</button>
          <button nz-button type="button" [disabled]="!clipboard" (click)="move()">{{ 'admin.move' | t }}</button>
          <button nz-button type="button" [disabled]="!clipboard" (click)="clearClipboard()">{{ 'file.clearClipboard' | t }}</button>
          @if (clipboard) {
            <nz-tag nzColor="processing">{{ 'file.clipboard' | t }}{{ clipboard }}</nz-tag>
          }
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <nz-card nzSize="small">
        <div class="file-layout">
          <aside class="file-tree">
            <div class="file-tree-title">{{ 'file.directory' | t }}</div>
            <button type="button" class="file-tree-item" [class.is-active]="!path" (click)="navigateTo('')">
              <span nz-icon nzType="home"></span><span>/</span>
            </button>
            @for (dir of directories; track dir.fullName) {
              <button type="button" class="file-tree-item" [class.is-active]="path === dir.fullName" (click)="navigateTo(dir.fullName)">
                <span nz-icon nzType="folder"></span><span class="file-tree-label" [title]="dir.name">{{ dir.name }}</span>
              </button>
            }
          </aside>

          <section class="file-main">
            <div class="file-breadcrumb">
              @for (crumb of breadcrumbs; track crumb.path; let last = $last) {
                @if (!last) {
                  <a (click)="navigateTo(crumb.path)">{{ crumb.label }}</a><span class="crumb-sep">/</span>
                } @else {
                  <span>{{ crumb.label }}</span>
                }
              }
            </div>

            <div class="file-toolbar">
              <nz-select [(ngModel)]="sort" (ngModelChange)="load()" style="width: 140px">
                <nz-option nzValue="name" [nzLabel]="'file.sortName' | t"></nz-option>
                <nz-option nzValue="size" [nzLabel]="'file.sortSize' | t"></nz-option>
                <nz-option nzValue="lastwrite" [nzLabel]="'file.sortTime' | t"></nz-option>
              </nz-select>
              <span class="muted">{{ 'file.count' | t: visibleItems.length }}</span>
            </div>

            <div class="file-filters" role="group" [attr.aria-label]="'file.filterByType' | t">
              <button type="button" class="file-chip" [class.is-active]="activeKind === 'all'" (click)="activeKind = 'all'">
                {{ 'file.kind.all' | t }}<span class="file-chip-count">{{ fileCount }}</span>
              </button>
              @for (kind of kindCounts; track kind.kind) {
                <button type="button" class="file-chip" [class.is-active]="activeKind === kind.kind" (click)="toggleKind(kind.kind)">
                  <span nz-icon [nzType]="kindIcon(kind.kind)"></span>
                  {{ ('file.kind.' + kind.kind) | t }}<span class="file-chip-count">{{ kind.count }}</span>
                </button>
              }
            </div>

            <nz-spin [nzSpinning]="loading">
              <nz-table [nzData]="visibleItems" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
                <thead>
                  <tr>
                    <th>{{ 'common.name' | t }}</th>
                    <th nzWidth="120px">{{ 'common.size' | t }}</th>
                    <th nzWidth="180px">{{ 'file.modified' | t }}</th>
                    <th nzWidth="360px">{{ 'common.operation' | t }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of visibleItems; track item.fullName || item.name) {
                    <tr>
                      <td>
                        <span class="file-row">
                          @if (item.directory) {
                            <span nz-icon [nzType]="kindIcon(item)" class="file-icon directory"></span>
                            <a (click)="openDirectory(item)">{{ item.name }}</a>
                          } @else {
                            <span nz-icon [nzType]="kindIcon(item)" class="file-icon"></span>
                            <span [title]="item.name">{{ item.name }}</span>
                          }
                        </span>
                      </td>
                      <td>{{ item.size || '-' }}</td>
                      <td>{{ item.lastWrite | date: 'yyyy-MM-dd HH:mm' }}</td>
                      <td>
                        @if (!item.directory) {
                          <button nz-button nzType="link" nzSize="small" (click)="download(item)">{{ 'common.download' | t }}</button>
                        }
                        <button nz-button nzType="link" nzSize="small" (click)="copy(item)">{{ 'admin.copy' | t }}</button>
                        @if (!item.directory && canCompressFile(item)) {
                          <button nz-button nzType="link" nzSize="small" data-action="compress" (click)="compress(item)">{{ 'admin.compress' | t }}</button>
                        }
                        @if (canDecompressFile(item)) {
                          <button nz-button nzType="link" nzSize="small" data-action="decompress" (click)="decompress(item)">{{ 'admin.decompress' | t }}</button>
                        }
                        @if (item.name !== '../') {
                          <button nz-button nzType="link" nzSize="small" (click)="openRename(item)">{{ 'file.rename' | t }}</button>
                          <button nz-button nzType="link" nzDanger nzSize="small" nz-popconfirm [nzPopconfirmTitle]="'file.deleteConfirm' | t" (nzOnConfirm)="remove(item)">{{ 'permission.flagDelete' | t }}</button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
              @if (!visibleItems.length && !loading) {
                <nz-empty [nzNotFoundContent]="activeKind === 'all' ? ('file.emptyDir' | t) : ('file.emptyFiltered' | t)"></nz-empty>
              }
            </nz-spin>
          </section>
        </div>
      </nz-card>

      <nz-modal
        [nzVisible]="!!nameDialog"
        [nzTitle]="nameDialog?.mode === 'mkdir' ? ('file.newFolder' | t) : ('file.rename' | t)"
        [nzOkLoading]="nameSubmitting"
        [nzOkText]="'common.ok' | t"
        [nzCancelText]="'common.cancel' | t"
        (nzOnCancel)="nameDialog = null"
        (nzOnOk)="submitName()"
        [nzWidth]="440"
      >
        <ng-container *nzModalContent>
          @if (nameDialog) {
            <div class="name-dialog">
              <label class="name-label">{{ nameDialog.mode === 'mkdir' ? ('file.folderName' | t) : ('file.newName' | t) }}</label>
              <input
                nz-input
                [(ngModel)]="nameDialog.value"
                [placeholder]="nameDialog.mode === 'mkdir' ? ('file.folderName' | t) : ('file.newName' | t)"
                (keyup.enter)="submitName()"
              />
              @if (nameDialog.error) {
                <div class="name-error">{{ nameDialog.error }}</div>
              }
              @if (nameDialog.mode === 'rename' && nameDialog.target) {
                <div class="muted name-hint">{{ 'file.currentName' | t }}{{ nameDialog.target.name }}</div>
              }
            </div>
          }
        </ng-container>
      </nz-modal>
    </div>
  `,
  styles: [
    `
      .hidden-input {
        display: none;
      }
      .file-toolbar {
        display: flex;
        align-items: center;
        gap: var(--sp-2);
        margin-bottom: var(--sp-2);
      }
      .file-layout {
        display: grid;
        grid-template-columns: 200px minmax(0, 1fr);
        gap: var(--sp-4);
      }
      .file-tree {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        padding-right: var(--sp-3);
        border-right: 1px solid var(--border);
      }
      .file-tree-title {
        margin-bottom: 4px;
        color: var(--text-2);
        font-weight: 600;
      }
      .file-tree-item {
        display: flex;
        align-items: center;
        gap: 6px;
        width: 100%;
        padding: 6px 8px;
        border: 0;
        border-radius: var(--radius-sm);
        background: transparent;
        color: var(--text-1);
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .file-tree-item:hover {
        background: var(--bg-fill);
      }
      .file-tree-item.is-active {
        background: var(--brand-bg);
        color: var(--brand);
      }
      .file-tree-label {
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .file-main {
        min-width: 0;
      }
      .file-breadcrumb {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        margin-bottom: 8px;
        color: var(--text-2);
      }
      .file-breadcrumb a {
        color: var(--brand);
        cursor: pointer;
      }
      .crumb-sep {
        color: var(--text-4);
      }
      .file-filters {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-bottom: 10px;
      }
      .file-chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 3px 9px;
        border: 1px solid var(--border);
        border-radius: 999px;
        background: var(--bg-card);
        color: var(--text-2);
        font: inherit;
        font-size: 12px;
        cursor: pointer;
      }
      .file-chip.is-active {
        border-color: var(--brand);
        background: var(--brand-bg);
        color: var(--brand);
      }
      .file-chip-count {
        opacity: 0.8;
        font-variant-numeric: tabular-nums;
      }
      @media (max-width: 900px) {
        .file-layout {
          grid-template-columns: 1fr;
        }
        .file-tree {
          flex-direction: row;
          flex-wrap: wrap;
          padding: 0 0 var(--sp-2);
          border-right: 0;
          border-bottom: 1px solid var(--border);
        }
        .file-tree-title {
          width: 100%;
          margin-bottom: 0;
        }
        .file-tree-item {
          width: auto;
        }
      }
      .thumb {
        width: 28px;
        height: 28px;
        object-fit: cover;
        border-radius: var(--radius-sm);
        border: 1px solid var(--border);
      }
      .name-dialog {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .name-label {
        font-weight: 500;
        color: var(--text-1);
      }
      .name-error {
        color: var(--danger);
        font-size: 12px;
      }
      .name-hint {
        font-size: 12px;
      }
    `,
  ],
})
export class FileManagerComponent implements OnInit {
  path = '';
  items: FileItem[] = [];
  loading = false;
  uploading = false;
  errorMessage = '';
  sort = 'name';
  clipboard = '';
  activeKind: 'all' | FileKind = 'all';
  /** 新建文件夹 / 重命名弹窗（H-05） */
  nameDialog: { mode: 'mkdir' | 'rename'; target?: FileItem; value: string; error: string } | null = null;
  nameSubmitting = false;

  constructor(
    private admin: AdminService,
    private message: NzMessageService,
    private i18n: I18nService,
  ) {}

  ngOnInit() {
    void this.load();
  }

  /** 当前目录的直接子目录（左树只展开当前层，避免遇到大目录时全量递归） */
  get directories(): FileItem[] {
    return this.items.filter((item) => item.directory && item.name && item.name !== '..' && item.name !== '.');
  }

  /** 可点击面包屑 */
  get breadcrumbs(): { path: string; label: string }[] {
    const parts = (this.path ?? '').replace(/\\/g, '/').split('/').filter(Boolean);
    const list = [{ path: '', label: '/' }];
    let acc = '';
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      list.push({ path: acc, label: part });
    }
    return list;
  }

  /** 当前目录实际出现的文件类型与数量 */
  get kindCounts() {
    return countFileKinds(this.items);
  }

  /** “全部”只统计文件，目录始终显示且不参与类型筛选 */
  get fileCount(): number {
    return this.items.filter((item) => !item.directory).length;
  }

  /** 目录始终显示，文件按选中类型筛选 */
  get visibleItems(): FileItem[] {
    if (this.activeKind === 'all') return this.items;
    return this.items.filter((item) => item.directory || fileKindOf(item) === this.activeKind);
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      this.items = await this.admin.files(this.path, this.sort);
    } catch (error) {
      this.errorMessage = resolveError(error).message || this.i18n.t('file.errLoadFailed');
    } finally {
      this.loading = false;
    }
  }

  openDirectory(item: FileItem) {
    this.navigateTo(item.name === '../' ? parentPath(this.path) : item.fullName);
  }

  /** 切换目录：重置类型筛选并重新加载 */
  navigateTo(path: string) {
    this.path = path;
    this.activeKind = 'all';
    void this.load();
  }

  /** 点击类型 chip：再次点击取消筛选 */
  toggleKind(kind: FileKind) {
    this.activeKind = this.activeKind === kind ? 'all' : kind;
  }

  /** 文件/目录类型图标 */
  kindIcon(itemOrKind: FileItem | FileKind): string {
    if (typeof itemOrKind === 'string') return fileKindIcon(itemOrKind);
    return fileKindIcon(fileKindOf(itemOrKind));
  }

  /** 新建文件夹（当前目录） */
  openMkdir() {
    this.nameDialog = { mode: 'mkdir', value: '', error: '' };
  }

  /** 重命名文件或目录 */
  openRename(item: FileItem) {
    this.nameDialog = { mode: 'rename', target: item, value: item.name, error: '' };
  }

  /** 提交新建/重命名：名称非空且不含 / \ ..（服务端会再校验一次） */
  async submitName() {
    if (!this.nameDialog || this.nameSubmitting) return;
    const dialog = this.nameDialog;
    const name = (dialog.value ?? '').trim();
    if (!name) {
      dialog.error = this.i18n.t('file.errNameRequired');
      return;
    }
    if (name.includes('/') || name.includes('\\') || name.includes('..')) {
      dialog.error = this.i18n.t('file.errNameInvalid');
      return;
    }
    this.nameSubmitting = true;
    try {
      if (dialog.mode === 'mkdir') await this.admin.mkdir(this.path, name);
      else await this.admin.rename(dialog.target?.fullName || '', name);
      this.message.success(dialog.mode === 'mkdir' ? this.i18n.t('file.msgFolderCreated') : this.i18n.t('file.msgRenamed'));
      this.nameDialog = null;
      await this.load();
    } catch (error) {
      dialog.error = resolveError(error).message || this.i18n.t('common.failed');
    } finally {
      this.nameSubmitting = false;
    }
  }

  async onUpload(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const check = validateUpload(file, { maxSizeMB: 100 });
    if (!check.ok) {
      this.message.error(
        check.reason === 'size'
          ? this.i18n.t('file.errUploadTooLarge', 100, check.sizeMB)
          : this.i18n.t('form.uploadTypeError', check.ext || this.i18n.t('common.unknown')),
      );
      return;
    }
    this.uploading = true;
    try {
      await this.admin.uploadFile(this.path, file);
      this.message.success(this.i18n.t('file.msgUploaded'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('file.errUploadFailed'));
    } finally {
      this.uploading = false;
    }
  }

  async download(item: FileItem) {
    try {
      await this.admin.downloadFile(item.fullName, item.name);
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('file.errDownloadFailed'));
    }
  }

  async remove(item: FileItem) {
    try {
      await this.admin.deleteFile(item.fullName);
      this.message.success(this.i18n.t('file.msgDeleted'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('common.deleteFailed'));
    }
  }

  async compress(item: FileItem) {
    try {
      await this.admin.compressFile(item.fullName);
      this.message.success(this.i18n.t('file.msgCompressed'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('file.errCompressFailed'));
    }
  }

  async decompress(item: FileItem) {
    try {
      await this.admin.decompressFile(item.fullName);
      this.message.success(this.i18n.t('file.msgDecompressed'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('file.errDecompressFailed'));
    }
  }

  async copy(item: FileItem) {
    try {
      await this.admin.copyFile(this.path, item.fullName);
      this.clipboard = item.name;
      this.message.success(this.i18n.t('file.msgCopied'));
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('file.errCopyFailed'));
    }
  }

  async paste() {
    try {
      await this.admin.pasteFile(this.path);
      this.clipboard = '';
      this.message.success(this.i18n.t('file.msgPasted'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('file.errPasteFailed'));
    }
  }

  async move() {
    try {
      await this.admin.moveFile(this.path);
      this.clipboard = '';
      this.message.success(this.i18n.t('file.msgMoved'));
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || this.i18n.t('file.errMoveFailed'));
    }
  }

  async clearClipboard() {
    try {
      await this.admin.clearClipboard(this.path);
      this.clipboard = '';
    } catch {
      this.clipboard = '';
    }
  }

  canCompressFile(item: FileItem): boolean {
    return canCompressFileOf(item);
  }

  canDecompressFile(item: FileItem): boolean {
    return canDecompressFileOf(item);
  }
}

/** 上级目录 */
function parentPath(path: string): string {
  const parts = (path ?? '').replace(/\\/g, '/').split('/').filter(Boolean);
  parts.pop();
  return parts.join('/');
}
