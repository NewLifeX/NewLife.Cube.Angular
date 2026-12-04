/**
 * 后端菜单图标名 → NG-ZORRO 图标名。
 *
 * 菜单库的 Icon 字段来源混杂：MVC 时代 FontAwesome（`fa-user`）、Element Plus
 * 组件名（`User`、`el-icon-setting`）、Ant Design 名（`SettingOutlined`）以及
 * 业务别名（`Databoard`）。统一在这里归一，未命中回退 `appstore`。
 */

/** 已注册的 ng-zorro 图标名（main.ts 同步注册） */
export const FALLBACK_ICON = 'appstore';

/** 归一化图标名：去前缀、去 Outline 后缀、转小写 */
export function normalizeIconName(icon?: string | null): string {
  let name = (icon ?? '').trim();
  if (!name) return '';
  // FontAwesome 常见写法：fa-solid fa-users / fa fa-user / fas fa-cog
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length > 1 && /^fa[srlb]?$|^fa-(solid|regular|brands|light)$/i.test(parts[0])) {
    name = parts[parts.length - 1];
  }
  name = name
    .replace(/^el-icon-/, '')
    .replace(/^icon-/, '')
    .replace(/Outline$/i, '')
    .replace(/^fa-/, '');
  return name.toLowerCase().replace(/[_\s]+/g, '-');
}

/** 图标别名表：键为归一化名称（不含连字符写法同时给出） */
const ICON_ALIASES: Record<string, string> = {
  // 用户与组织
  user: 'user', users: 'team', team: 'team', usergroup: 'team', usergroupadd: 'user-add',
  useradd: 'user-add', avatar: 'user', profile: 'profile', idcard: 'idcard', contact: 'idcard',
  // 部门必须与用户区分：UserFilled 走多人图标
  userfilled: 'team', circleplus: 'plus-circle', dataline: 'fund',
  people: 'team', person: 'user', employee: 'user', staff: 'team', org: 'team', organization: 'team',
  department: 'team', dept: 'team', company: 'shop', tenant: 'shop', role: 'safety-certificate',
  // 导航与布局
  home: 'home', homefilled: 'home', dashboard: 'dashboard', workbench: 'dashboard',
  monitor: 'monitor', odometer: 'dashboard', desktop: 'desktop', laptop: 'laptop', mobile: 'mobile',
  phone: 'mobile', menu: 'menu', nav: 'menu', list: 'table', tree: 'switcher', appstore: 'appstore',
  apps: 'appstore', grid: 'appstore', component: 'appstore', layout: 'layout', skin: 'skin',
  setting: 'setting', settings: 'setting', config: 'setting', option: 'setting', control: 'sliders',
  slider: 'sliders', filter: 'filter', funnel: 'filter', operation: 'sliders', lov: 'sliders',
  tool: 'tool', tools: 'tool', build: 'tool', maintenance: 'tool', hammer: 'tool', wrench: 'tool',
  // 数据与文件
  file: 'file', files: 'folder', folder: 'folder', folderopen: 'folder-open', dir: 'folder',
  directory: 'folder', document: 'file-text', doc: 'file-text', article: 'file-text', text: 'file-text',
  book: 'book', read: 'read', note: 'file-text', library: 'book', archive: 'container',
  container: 'container', box: 'container', package: 'container', database: 'database', db: 'database',
  databoard: 'database', table: 'table', gridtable: 'table', sheet: 'table', excel: 'table', form: 'form', edit: 'edit',
  copy: 'copy', attachment: 'paper-clip', paperclip: 'paper-clip', upload: 'upload', download: 'download',
  cloud: 'cloud', server: 'hdd', hdd: 'hdd', storage: 'database', backup: 'database',
  // 业务
  shop: 'shop', store: 'shop', mall: 'shop', goods: 'shopping', product: 'shopping', cart: 'shopping',
  wallet: 'wallet', money: 'pay-circle', pay: 'pay-circle', payment: 'pay-circle', finance: 'fund',
  fund: 'fund', chart: 'fund', charts: 'fund', barchart: 'fund', linechart: 'fund', piechart: 'pie-chart',
  report: 'fund', statistics: 'fund', stat: 'fund', task: 'schedule', schedule: 'schedule', job: 'schedule',
  cron: 'schedule', cronjob: 'schedule', widget: 'project', area: 'environment', app: 'appstore',
  timer: 'read', clock: 'clock-circle', time: 'clock-circle', calendar: 'calendar', date: 'calendar',
  // 安全与状态
  lock: 'lock', unlock: 'unlock', key: 'key', security: 'safety-certificate', safe: 'safety-certificate',
  safetycertificate: 'safety-certificate', safety: 'safety-certificate', shield: 'safety-certificate',
  permission: 'key', auth: 'key', authorize: 'key', audit: 'audit', log: 'read', logs: 'read',
  warning: 'warning', alert: 'warning', error: 'warning', info: 'info-circle', notice: 'info-circle',
  bell: 'bell', message: 'message', messages: 'message', mail: 'mail', email: 'mail', sms: 'mobile',
  notification: 'bell', notify: 'bell', send: 'send', feedback: 'message',
  // 系统与网络
  global: 'global', globe: 'global', language: 'global', world: 'global', link: 'link', url: 'link',
  api: 'api', code: 'code', bug: 'exception', exception: 'exception', wifi: 'wifi', network: 'wifi',
  connection: 'link', sync: 'sync', refresh: 'sync', reload: 'sync', transfer: 'sync',
  // 其他
  star: 'star', favorite: 'star', heart: 'heart', like: 'heart', gift: 'gift', trophy: 'trophy',
  award: 'trophy', fire: 'fire', hot: 'fire', rise: 'rise', trend: 'rise', picture: 'picture',
  image: 'picture', photo: 'picture', media: 'picture', video: 'play-circle', play: 'play-circle',
  sound: 'sound', volume: 'sound', number: 'number', tag: 'tag', tags: 'tag', category: 'tag',
  project: 'project', solution: 'project', experiment: 'experiment', test: 'experiment', lab: 'experiment',
  compass: 'compass', guide: 'compass', qrcode: 'qrcode', scan: 'scan', robot: 'robot', ai: 'robot',
  bolt: 'thunderbolt', thunder: 'thunderbolt', thunderbolt: 'thunderbolt', flash: 'thunderbolt',
  'chart-bar': 'fund', 'chart-line': 'fund', 'chart-pie': 'pie-chart', 'bar-chart': 'fund',
  'line-chart': 'fund', 'pie-chart': 'pie-chart', 'area-chart': 'fund', 'dot-chart': 'fund',
  'clock-circle': 'clock-circle', 'safety-certificate': 'safety-certificate', 'id-card': 'idcard',
  'file-text': 'file-text', 'user-add': 'user-add', 'folder-open': 'folder-open',
  // 中文菜单库常见图标名（拼音缩写）
  'shouye': 'home', 'guanli': 'setting', 'xitong': 'setting', 'yonghu': 'user', 'jiaose': 'safety-certificate',
  'caidan': 'menu', 'rizhi': 'read', 'peizhi': 'setting', 'wenda': 'message', 'xiaoxi': 'bell',
};

/**
 * 归一化名称 → ng-zorro 图标
 *
 * @param icon 后端下发的图标名
 * @param alias 备用名称（通常是菜单实体名），`icon` 未命中时继续用它解析
 * @returns ng-zorro 图标名；都不识别返回兜底图标
 */
export function menuIconName(icon?: string | null, alias?: string | null): string {
  const name = normalizeIconName(icon);
  if (name) {
    if (ICON_ALIASES[name]) return ICON_ALIASES[name];
    const compact = name.replace(/-/g, '');
    if (ICON_ALIASES[compact]) return ICON_ALIASES[compact];
    // 已是合法 ng-zorro 图标名（如 user / team / appstore）
    if (/^[a-z][a-z0-9-]*$/.test(name)) return name;
  }
  // 未配置图标时用菜单实体名兜底（Widget / CronJob / Attachment…），避免整列落到同一个兜底图标
  if (alias) {
    const aliasName = normalizeIconName(alias);
    if (aliasName) {
      if (ICON_ALIASES[aliasName]) return ICON_ALIASES[aliasName];
      const aliasCompact = aliasName.replace(/-/g, '');
      if (ICON_ALIASES[aliasCompact]) return ICON_ALIASES[aliasCompact];
      if (/^[a-z][a-z0-9-]*$/.test(aliasName)) return aliasName;
    }
  }
  return FALLBACK_ICON;
}

/** 菜单是否外链（http(s) 或 //） */
export function isExternalMenuUrl(url?: string | null): boolean {
  return /^(https?:)?\/\//i.test((url ?? '').trim());
}

/** 菜单是否新窗口打开（显式 newWindow 或外链） */
export function shouldOpenInNewWindow(menu: { url?: string | null; newWindow?: boolean | null }): boolean {
  return menu.newWindow === true || isExternalMenuUrl(menu.url);
}

/** 权限过滤：隐藏 visible=false 的菜单（保留其子项） */
export function filterVisibleMenus<T extends { visible?: boolean; children?: T[] }>(menus: T[] | null | undefined): T[] {
  const result: T[] = [];
  for (const item of menus ?? []) {
    const children = filterVisibleMenus(item.children);
    if (item.visible === false && !children.length) continue;
    result.push(children === item.children ? item : { ...item, children });
  }
  return result;
}
