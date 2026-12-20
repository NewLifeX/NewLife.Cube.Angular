/**
 * 浏览器文件下载辅助。
 */

/**
 * 从 Content-Disposition 读取文件名（优先 filename*）。
 *
 * @param header 响应头
 * @returns 文件名；无法解析时为空串
 */
export function fileNameFromDisposition(header?: string | null): string {
  const text = header ?? '';
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(text);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
    } catch {
      /* 非法编码继续尝试普通 filename */
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(text);
  return plain?.[1]?.trim() ?? '';
}

/**
 * 保存 Blob 为本地文件。
 *
 * @param blob 文件内容
 * @param filename 文件名
 */
export function saveBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * 从响应或响应体里取出 Blob。
 *
 * @param payload AxiosResponse 或 Blob
 * @returns Blob；不是二进制响应时返回 null
 */
export function blobOf(payload: unknown): Blob | null {
  if (typeof Blob === 'undefined') return null;
  if (payload instanceof Blob) return payload;
  if (payload && typeof payload === 'object') {
    const data = (payload as { data?: unknown }).data;
    if (data instanceof Blob) return data;
  }
  return null;
}
