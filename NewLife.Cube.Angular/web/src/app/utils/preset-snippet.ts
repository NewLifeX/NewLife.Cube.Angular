/**
 * 页面扩展骨架：开发模式下复制到剪贴板，开发者修改后用 registerPagePreset 接入。
 */

/**
 * 生成页面扩展骨架。
 *
 * @param routePath 当前 api 前缀（如 /Admin/User）
 * @returns 可直接粘贴的 TypeScript 代码
 */
export function buildPagePresetSnippet(routePath: string): string {
  const path = (routePath || '/').replace(/'/g, '');
  return [
    `registerPagePreset('${path}', {`,
    '  list: { order: [] },',
    '  form: { columns: 2 },',
    '  search: { remove: [] },',
    '  toolbar: { remove: [] },',
    '});',
    '',
  ].join('\n');
}
