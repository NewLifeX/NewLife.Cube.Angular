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
import { resolveError } from '../../utils/http';
import { validateUpload } from '../../utils/sanitize';
import { fileExtension } from '../../utils/sanitize';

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
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="page">
      <div class="page-head">
        <div>
          <h1 class="page-title">文件管理</h1>
          <p class="page-subtitle">当前目录：<span class="mono">{{ path || '/' }}</span></p>
        </div>
        <div class="page-actions">
          <button nz-button (click)="load()" [nzLoading]="loading"><span nz-icon nzType="reload"></span>刷新</button>
          <button nz-button nzType="primary" type="button" (click)="uploadInput.click()" [nzLoading]="uploading">
            <span nz-icon nzType="upload"></span>上传
          </button>
          <button nz-button type="button" (click)="openMkdir()">
            <span nz-icon nzType="folder-add"></span>新建文件夹
          </button>
          <input #uploadInput type="file" class="hidden-input" (change)="onUpload($event)" />
          <button nz-button type="button" [disabled]="!clipboard" (click)="paste()">粘贴</button>
          <button nz-button type="button" [disabled]="!clipboard" (click)="move()">移动</button>
          <button nz-button type="button" [disabled]="!clipboard" (click)="clearClipboard()">清空剪切板</button>
          @if (clipboard) {
            <nz-tag nzColor="processing">剪切板：{{ clipboard }}</nz-tag>
          }
        </div>
      </div>

      @if (errorMessage) {
        <nz-alert nzType="error" [nzMessage]="errorMessage" nzShowIcon style="margin-bottom: 16px"></nz-alert>
      }

      <nz-card nzSize="small">
        <div class="file-toolbar">
          <nz-select [(ngModel)]="sort" (ngModelChange)="load()" style="width: 140px">
            <nz-option nzValue="name" nzLabel="按名称"></nz-option>
            <nz-option nzValue="size" nzLabel="按大小"></nz-option>
            <nz-option nzValue="lastwrite" nzLabel="按修改时间"></nz-option>
          </nz-select>
          <span class="muted">共 {{ items.length }} 项</span>
        </div>

        <nz-spin [nzSpinning]="loading">
          <nz-table [nzData]="items" nzSize="small" [nzShowPagination]="false" [nzFrontPagination]="false">
            <thead>
              <tr>
                <th>名称</th>
                <th nzWidth="120px">大小</th>
                <th nzWidth="180px">修改时间</th>
                <th nzWidth="360px">操作</th>
              </tr>
            </thead>
            <tbody>
              @for (item of items; track item.fullName || item.name) {
                <tr>
                  <td>
                    <span class="file-row">
                      @if (item.directory) {
                        <span nz-icon nzType="folder" class="file-icon directory"></span>
                        <a (click)="openDirectory(item)">{{ item.name }}</a>
                      } @else {
                        <span nz-icon [nzType]="isImage(item) ? 'picture' : 'file'" class="file-icon"></span>
                        <span>{{ item.name }}</span>
                      }
                    </span>
                  </td>
                  <td>{{ item.size || '-' }}</td>
                  <td>{{ item.lastWrite | date: 'yyyy-MM-dd HH:mm' }}</td>
                  <td>
                    @if (!item.directory) {
                      <button nz-button nzType="link" nzSize="small" (click)="download(item)">下载</button>
                    }
                    <button nz-button nzType="link" nzSize="small" (click)="copy(item)">复制</button>
                    @if (item.directory) {
                      <button nz-button nzType="link" nzSize="small" (click)="compress(item)">压缩</button>
                    } @else if (isZip(item)) {
                      <button nz-button nzType="link" nzSize="small" (click)="decompress(item)">解压</button>
                    }
                    @if (item.name !== '../') {
                      <button nz-button nzType="link" nzSize="small" (click)="openRename(item)">重命名</button>
                      <button nz-button nzType="link" nzDanger nzSize="small" nz-popconfirm nzPopconfirmTitle="确认删除？不可恢复" (nzOnConfirm)="remove(item)">删除</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!items.length && !loading) {
            <nz-empty nzNotFoundContent="目录为空"></nz-empty>
          }
        </nz-spin>
      </nz-card>

      <nz-modal
        [nzVisible]="!!nameDialog"
        [nzTitle]="nameDialog?.mode === 'mkdir' ? '新建文件夹' : '重命名'"
        [nzOkLoading]="nameSubmitting"
        nzOkText="确定"
        nzCancelText="取消"
        (nzOnCancel)="nameDialog = null"
        (nzOnOk)="submitName()"
        [nzWidth]="440"
      >
        <ng-container *nzModalContent>
          @if (nameDialog) {
            <div class="name-dialog">
              <label class="name-label">{{ nameDialog.mode === 'mkdir' ? '文件夹名称' : '新名称' }}</label>
              <input
                nz-input
                [(ngModel)]="nameDialog.value"
                [placeholder]="nameDialog.mode === 'mkdir' ? '文件夹名称' : '新名称'"
                (keyup.enter)="submitName()"
              />
              @if (nameDialog.error) {
                <div class="name-error">{{ nameDialog.error }}</div>
              }
              @if (nameDialog.mode === 'rename' && nameDialog.target) {
                <div class="muted name-hint">当前名称：{{ nameDialog.target.name }}</div>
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
  /** 新建文件夹 / 重命名弹窗（H-05） */
  nameDialog: { mode: 'mkdir' | 'rename'; target?: FileItem; value: string; error: string } | null = null;
  nameSubmitting = false;

  constructor(
    private admin: AdminService,
    private message: NzMessageService,
  ) {}

  ngOnInit() {
    void this.load();
  }

  async load() {
    this.loading = true;
    this.errorMessage = '';
    try {
      this.items = await this.admin.files(this.path, this.sort);
    } catch (error) {
      this.errorMessage = resolveError(error).message || '目录加载失败';
    } finally {
      this.loading = false;
    }
  }

  openDirectory(item: FileItem) {
    this.path = item.name === '../' ? parentPath(this.path) : item.fullName;
    void this.load();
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
      dialog.error = '名称不能为空';
      return;
    }
    if (name.includes('/') || name.includes('\\') || name.includes('..')) {
      dialog.error = '名称不能包含 / \\ 或 ..';
      return;
    }
    this.nameSubmitting = true;
    try {
      if (dialog.mode === 'mkdir') await this.admin.mkdir(this.path, name);
      else await this.admin.rename(dialog.target?.fullName || '', name);
      this.message.success(dialog.mode === 'mkdir' ? '文件夹已创建' : '重命名成功');
      this.nameDialog = null;
      await this.load();
    } catch (error) {
      dialog.error = resolveError(error).message || '操作失败';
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
      this.message.error(check.reason === 'size' ? `文件超过 100 MB 限制（${check.sizeMB} MB）` : `不支持的文件类型：${check.ext || '未知'}`);
      return;
    }
    this.uploading = true;
    try {
      await this.admin.uploadFile(this.path, file);
      this.message.success('上传成功');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '上传失败');
    } finally {
      this.uploading = false;
    }
  }

  async download(item: FileItem) {
    try {
      await this.admin.downloadFile(item.fullName, item.name);
    } catch (error) {
      this.message.error(resolveError(error).message || '下载失败');
    }
  }

  async remove(item: FileItem) {
    try {
      await this.admin.deleteFile(item.fullName);
      this.message.success('已删除');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '删除失败');
    }
  }

  async compress(item: FileItem) {
    try {
      await this.admin.compressFile(item.fullName);
      this.message.success('压缩完成');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '压缩失败');
    }
  }

  async decompress(item: FileItem) {
    try {
      await this.admin.decompressFile(item.fullName);
      this.message.success('解压完成');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '解压失败');
    }
  }

  async copy(item: FileItem) {
    try {
      await this.admin.copyFile(this.path, item.fullName);
      this.clipboard = item.name;
      this.message.success('已复制到剪切板，进入目标目录后粘贴');
    } catch (error) {
      this.message.error(resolveError(error).message || '复制失败');
    }
  }

  async paste() {
    try {
      await this.admin.pasteFile(this.path);
      this.clipboard = '';
      this.message.success('粘贴完成');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '粘贴失败');
    }
  }

  async move() {
    try {
      await this.admin.moveFile(this.path);
      this.clipboard = '';
      this.message.success('移动完成');
      await this.load();
    } catch (error) {
      this.message.error(resolveError(error).message || '移动失败');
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

  isImage(item: FileItem): boolean {
    return ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg', '.ico'].includes(fileExtension(item.name));
  }

  isZip(item: FileItem): boolean {
    return ['.zip', '.rar', '.7z', '.gz', '.tar'].includes(fileExtension(item.name));
  }
}

/** 上级目录 */
function parentPath(path: string): string {
  const parts = (path ?? '').replace(/\\/g, '/').split('/').filter(Boolean);
  parts.pop();
  return parts.join('/');
}
