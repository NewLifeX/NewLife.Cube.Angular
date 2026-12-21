import { Injectable } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import type { ApiResponse, DataField, PageMeta } from '@newlifex/cube';
import { ApiService } from './api.service';
import { withPagination } from '../utils/pagination';
import type { PermissionTreeResponse } from '../utils/permission-tree';

/** 权限树响应（含受限标记）：租户管理员只能授予自己拥有的权限位 */

/** 文件项（/api/Admin/File 返回） */
export interface FileItem {
  name: string;
  fullName: string;
  raw: string;
  directory: boolean;
  size?: string;
  lastWrite?: string;
}

/** 大小写不敏感取字段（后端默认 PascalCase，兼容 camelCase） */
function pickField(row: Record<string, unknown>, name: string): unknown {
  if (name in row) return row[name];
  const lower = name.toLowerCase();
  for (const key of Object.keys(row)) {
    if (key.toLowerCase() === lower) return row[key];
  }
  return undefined;
}

/** 归一文件项，保证页面只处理 camelCase */
function toFileItem(row: Record<string, unknown>): FileItem {
  return {
    name: String(pickField(row, 'name') ?? ''),
    fullName: String(pickField(row, 'fullName') ?? ''),
    raw: String(pickField(row, 'raw') ?? ''),
    directory: pickField(row, 'directory') === true || String(pickField(row, 'directory')) === 'true',
    size: pickField(row, 'size') == null ? undefined : String(pickField(row, 'size')),
    lastWrite: pickField(row, 'lastWrite') == null ? undefined : String(pickField(row, 'lastWrite')),
  };
}

/** 设置中心分区 */
export interface SettingSection {
  key: string;
  path: string;
  /** 标题词条键 */
  titleKey: string;
  /** 说明词条键 */
  descriptionKey: string;
  /** true=单对象配置（ConfigController），false=列表型（跳转实体页） */
  config: boolean;
  /** true=列表型实体但按单对象编辑（短信/邮件配置只有一条当前配置） */
  entityConfig?: boolean;
  icon: string;
}

/** 设置中心：单对象配置页 + 列表页 */
export const SETTING_SECTIONS: SettingSection[] = [
  { key: 'core', path: '/Admin/Core', titleKey: 'admin.section.core', descriptionKey: 'admin.section.coreDesc', config: true, icon: 'setting' },
  { key: 'cube', path: '/Admin/Cube', titleKey: 'admin.section.cube', descriptionKey: 'admin.section.cubeDesc', config: true, icon: 'appstore' },
  { key: 'angular', path: '/Admin/Angular', titleKey: 'admin.section.angular', descriptionKey: 'admin.section.angularDesc', config: true, icon: 'skin' },
  { key: 'sys', path: '/Admin/Sys', titleKey: 'admin.section.sys', descriptionKey: 'admin.section.sysDesc', config: true, icon: 'database' },
  { key: 'star', path: '/Admin/Star', titleKey: 'admin.section.star', descriptionKey: 'admin.section.starDesc', config: true, icon: 'star' },
  { key: 'xcode', path: '/Admin/XCode', titleKey: 'admin.section.xcode', descriptionKey: 'admin.section.xcodeDesc', config: true, icon: 'code' },
  { key: 'sms', path: '/Admin/SmsConfig', titleKey: 'admin.section.sms', descriptionKey: 'admin.section.smsDesc', config: true, entityConfig: true, icon: 'mobile' },
  { key: 'mail', path: '/Admin/MailConfig', titleKey: 'admin.section.mail', descriptionKey: 'admin.section.mailDesc', config: true, entityConfig: true, icon: 'mail' },
  { key: 'parameter', path: '/Admin/Parameter', titleKey: 'admin.section.parameter', descriptionKey: 'admin.section.parameterDesc', config: false, icon: 'sliders' },
  { key: 'lov', path: '/Admin/Lov', titleKey: 'admin.section.lov', descriptionKey: 'admin.section.lovDesc', config: false, icon: 'tag' },
  { key: 'menu', path: '/Admin/Menu', titleKey: 'admin.section.menu', descriptionKey: 'admin.section.menuDesc', config: false, icon: 'menu' },
  { key: 'oauth', path: '/Admin/OAuthConfig', titleKey: 'admin.section.oauth', descriptionKey: 'admin.section.oauthDesc', config: false, icon: 'key' },
];

/**
 * 系统管理服务（共享包未封装，按现有 Admin 端点实现）。
 * 权限树/保存、用户角色、设置中心单对象读写、文件管理。
 */
@Injectable({ providedIn: 'root' })
export class AdminService {
  constructor(private api: ApiService) {}

  private get client() {
    return this.api.api.client;
  }

  // ── 角色权限 ──
  /**
   * 权限树。
   *
   * 响应在 `{ role, tree }` 之外带 `restricted`：租户管理员只能改动自己拥有的权限位。
   *
   * @param roleId 角色编号
   * @returns 角色、菜单树与受限标记
   */
  async permissionTree(roleId: number): Promise<PermissionTreeResponse & { restricted?: boolean }> {
    const res = await this.client.get<ApiResponse<PermissionTreeResponse & { restricted?: boolean }>>(
      '/api/Admin/Role/PermissionTree',
      { params: { roleId } },
    );
    return res.data?.data ?? {};
  }

  /** 保存权限串 `1#3,2#8` */
  async savePermission(roleId: number, permission: string): Promise<void> {
    await this.client.post('/api/Admin/Role/SavePermission', { roleId, permission });
  }

  /** 角色列表（用于权限页标题与切换） */
  async roles(): Promise<Record<string, unknown>[]> {
    const res = await this.api.page.getList('/Admin/Role', withPagination({}, 1, 200));
    return (res.data ?? []) as Record<string, unknown>[];
  }

  // ── 用户角色 ──
  /** 读取用户（含 RoleId / RoleIds） */
  async user(id: number | string): Promise<Record<string, unknown>> {
    const res = await this.client.get<ApiResponse<Record<string, unknown>>>(`/api/Admin/User/${encodeURIComponent(id)}`);
    return res.data?.data ?? {};
  }

  /** 保存用户角色 */
  async saveUserRoles(id: number | string, roleId: number, roleIds: string): Promise<void> {
    await this.api.page.update('/Admin/User', { id, roleId, roleIds }, id);
  }

  // ── 设置中心 ──
  /** 读取设置页元数据 */
  async settingsMeta(path: string): Promise<PageMeta> {
    const res = await this.api.page.getPage(path, { refresh: true });
    return (res.data ?? {}) as PageMeta;
  }

  /** 读取单对象配置当前值 */
  async settingsValue(path: string): Promise<Record<string, unknown>> {
    const res = await this.client.get<ApiResponse<Record<string, unknown>>>(path);
    const body = res.data as unknown;
    if (body && typeof body === 'object' && 'data' in (body as Record<string, unknown>)) {
      const data = (body as { data?: unknown }).data;
      if (data && typeof data === 'object') return data as Record<string, unknown>;
    }
    return (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  }

  /** 保存单对象配置 */
  async saveSettings(path: string, value: Record<string, unknown>): Promise<void> {
    await this.client.put(path, value);
  }

  /** 读取列表型配置的当前记录（短信/邮件配置默认只有一条） */
  async settingsEntity(path: string): Promise<Record<string, unknown>> {
    const res = await this.api.page.getList(path, withPagination({}, 1, 1));
    const list = (res.data ?? []) as Record<string, unknown>[];
    return list[0] ?? {};
  }

  /** 保存列表型配置：有主键更新，无主键新增 */
  async saveSettingsEntity(path: string, value: Record<string, unknown>): Promise<void> {
    const id = value['id'] ?? value['Id'] ?? value['ID'];
    if (id !== undefined && id !== null && id !== '') await this.api.page.update(path, value, id as string | number);
    else await this.api.page.add(path, value);
  }

  /** 字段按分类分组（表单与设置共用） */
  groupFields(fields: DataField[], groupBy: 'category' | 'flat' = 'category'): { title: string; titleKey?: string; fields: DataField[] }[] {
    if (groupBy === 'flat' || !fields.some((field) => !!field.category)) {
      return [{ title: '', titleKey: 'form.sectionBasic', fields }];
    }
    const groups: { title: string; titleKey?: string; fields: DataField[] }[] = [];
    for (const field of fields) {
      const title = field.category || '';
      const titleKey = title ? undefined : 'form.sectionOther';
      let group = groups.find((item) => item.title === title && item.titleKey === titleKey);
      if (!group) groups.push(group = { title, titleKey, fields: [] });
      group.fields.push(field);
    }
    return groups;
  }

  // ── 文件管理 ──
  /** 目录列表 */
  async files(path: string, sort = 'name'): Promise<FileItem[]> {
    const res = await this.client.get<ApiResponse<Record<string, unknown>[]>>('/api/Admin/File', {
      params: { r: path, sort },
    });
    return Array.isArray(res.data?.data) ? res.data.data.map(toFileItem) : [];
  }

  /** 新建文件夹（H-05）：form 字段 r=父目录相对路径、name=文件夹名 */
  async mkdir(path: string, name: string): Promise<string> {
    const form = new HttpParams().set('r', path ?? '').set('name', name);
    const res = await this.client.post<ApiResponse<string>>('/api/Admin/File/Mkdir', form);
    return String(res.data?.data ?? '');
  }

  /** 重命名文件或目录（H-05）：form 字段 r=目标相对路径、name=新名称 */
  async rename(path: string, name: string): Promise<string> {
    const form = new HttpParams().set('r', path ?? '').set('name', name);
    const res = await this.client.post<ApiResponse<string>>('/api/Admin/File/Rename', form);
    return String(res.data?.data ?? '');
  }

  /** 删除文件或目录 */
  async deleteFile(path: string): Promise<void> {
    await this.client.post('/api/Admin/File/Delete', null, { params: { r: path } });
  }

  /** 压缩 */
  async compressFile(path: string): Promise<void> {
    await this.client.post('/api/Admin/File/Compress', null, { params: { r: path } });
  }

  /** 解压 */
  async decompressFile(path: string): Promise<void> {
    await this.client.post('/api/Admin/File/Decompress', null, { params: { r: path } });
  }

  /** 上传到目录 */
  async uploadFile(path: string, file: File): Promise<void> {
    const form = new FormData();
    form.append('file', file);
    await this.client.post('/api/Admin/File/Upload', form, {
      params: { r: path },
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }

  /** 下载（浏览器保存） */
  async downloadFile(path: string, name?: string): Promise<void> {
    const res = await this.client.post('/api/Admin/File/Download', null, {
      params: { r: path },
      responseType: 'blob',
    });
    const payload = res as unknown as Blob | { data: Blob };
    const blob = payload instanceof Blob ? payload : payload.data;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name || path.split(/[\\/]/).pop() || 'download';
    link.click();
    URL.revokeObjectURL(url);
  }

  /** 复制到剪切板 */
  async copyFile(path: string, from: string): Promise<void> {
    await this.client.post('/api/Admin/File/Copy', null, { params: { r: path, f: from } });
  }

  /** 粘贴（复制） */
  async pasteFile(path: string): Promise<void> {
    await this.client.post('/api/Admin/File/Paste', null, { params: { r: path } });
  }

  /** 粘贴（移动） */
  async moveFile(path: string): Promise<void> {
    await this.client.post('/api/Admin/File/Move', null, { params: { r: path } });
  }

  /** 清空剪切板 */
  async clearClipboard(path: string): Promise<void> {
    await this.client.post('/api/Admin/File/ClearClipboard', null, { params: { r: path } });
  }
}
