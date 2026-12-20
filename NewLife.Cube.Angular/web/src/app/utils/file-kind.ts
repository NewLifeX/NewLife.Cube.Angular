/**
 * 文件管理纯逻辑：类型分组、筛选、压缩/解压动作可用性。
 */

import type { FileItem } from '../services/admin.service';

/** 文件类型分组（目录不计入筛选） */
export type FileKind = 'image' | 'archive' | 'document' | 'media' | 'code' | 'other';

/** 可解压的压缩包后缀（含 . 前缀） */
export const ARCHIVE_EXTENSIONS = ['.zip', '.rar', '.7z', '.tar', '.gz', '.tgz', '.bz2', '.xz'];

/** 不再压缩的后缀：自身已压缩或数据库备份 */
const NO_COMPRESS_EXTENSIONS = [...ARCHIVE_EXTENSIONS, '.db', '.bak'];

const KIND_EXTENSIONS: Record<FileKind, string[]> = {
  image: ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.ico', '.tif', '.tiff'],
  archive: [...ARCHIVE_EXTENSIONS, '.zipx', '.jar'],
  document: ['.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.pdf', '.txt', '.md', '.csv', '.json', '.xml', '.html', '.htm'],
  media: ['.mp4', '.avi', '.mov', '.mkv', '.flv', '.mp3', '.wav', '.flac', '.ogg'],
  code: ['.cs', '.js', '.ts', '.vue', '.css', '.scss', '.sql', '.py', '.java', '.go', '.yml', '.yaml', '.config'],
  other: [],
};

/** 类型展示顺序 */
export const FILE_KIND_ORDER: FileKind[] = ['image', 'archive', 'document', 'media', 'code', 'other'];

/** 小写扩展名（含点） */
export function extensionOf(name: string): string {
  const index = (name ?? '').lastIndexOf('.');
  return index > 0 ? name.slice(index).toLowerCase() : '';
}

/** 按扩展名归类；目录返回 directory */
export function fileKindOf(item: Pick<FileItem, 'name' | 'directory'>): FileKind | 'directory' {
  if (item.directory) return 'directory';
  const ext = extensionOf(item.name);
  return FILE_KIND_ORDER.find((kind) => KIND_EXTENSIONS[kind].includes(ext)) ?? 'other';
}

/** 类型对应的 ng-zorro 图标名 */
export function fileKindIcon(kind: FileKind | 'directory'): string {
  switch (kind) {
    case 'directory':
      return 'folder';
    case 'image':
      return 'picture';
    case 'archive':
      return 'container';
    case 'media':
      return 'play-circle';
    case 'code':
      return 'code';
    case 'document':
    case 'other':
    default:
      return 'file';
  }
}

/** 目录不压缩，已压缩包与数据库/备份文件也不再压缩 */
export function canCompressFile(item: Pick<FileItem, 'name' | 'directory'>): boolean {
  if (item.directory || item.name === '..' || item.name === '.') return false;
  return !NO_COMPRESS_EXTENSIONS.includes(extensionOf(item.name));
}

/** 只有压缩包可以解压，目录不提供解压 */
export function canDecompressFile(item: Pick<FileItem, 'name' | 'directory'>): boolean {
  return !item.directory && ARCHIVE_EXTENSIONS.includes(extensionOf(item.name));
}

/**
 * 统计当前目录实际出现的文件类型与数量（目录不计数）。
 *
 * @param items 当前目录项
 * @returns 按固定顺序出现的类型及数量
 */
export function countFileKinds(
  items: readonly Pick<FileItem, 'name' | 'directory'>[],
): { kind: FileKind; count: number }[] {
  const counts = new Map<FileKind, number>();
  let total = 0;
  for (const item of items) {
    if (item.directory) continue;
    total += 1;
    const kind = fileKindOf(item) as FileKind;
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const result = FILE_KIND_ORDER.filter((kind) => counts.has(kind)).map((kind) => ({
    kind,
    count: counts.get(kind) ?? 0,
  }));
  // total 通过 filter 可推导；保留空列表时返回空
  void total;
  return result;
}
