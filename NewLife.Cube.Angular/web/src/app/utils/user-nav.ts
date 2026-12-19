/**
 * 用户导航（UserNav）纯逻辑。
 *
 * 两类上下文：
 * - 本人账户：资料 / 账号安全 / 我的租户（多租户开启才出现）；
 * - 系统管理员查看目标用户：资料详情、关联账号、令牌、OAuth 日志、操作日志、通知记录。
 *
 * 这里不依赖 Angular 或网络，所有权限、编号解析与激活态规则都可在 Node 单测中覆盖。
 */

/** 用户导航图标语义名，视图层负责映射到 NG-ZORRO 图标类型。 */
export type UserNavIcon =
  | 'user'
  | 'lock'
  | 'shop'
  | 'link'
  | 'key'
  | 'clock-circle'
  | 'file-text'
  | 'bell';

/** 单个导航入口。 */
export interface UserNavItem {
  /** 稳定键 */
  key: string;
  /** 词表键 */
  labelKey: string;
  /** 图标语义名 */
  icon: UserNavIcon;
  /** 目标页面路径 */
  path: string;
  /** 跟随目标的路由查询参数 */
  query: Record<string, string>;
  /** 是否为当前激活项 */
  active: boolean;
}

/** 当前页面解析出的导航模型。 */
export interface UserNavModel {
  /** account=本人账户；user=管理员查看指定用户 */
  kind: 'account' | 'user';
  /** 目标用户编号；本人账户上下文为 0 */
  targetId: number;
  /** 导航项 */
  items: UserNavItem[];
}

/** 构造模型所需的最小路由与身份输入。 */
export interface UserNavInput {
  /** 当前前端路径 */
  path: string;
  /** 当前查询参数（Angular ParamMap 同形对象） */
  query?: Record<string, unknown>;
  /** 当前路由参数（如 /Detail/:id 的 id） */
  params?: Record<string, unknown>;
  /** 是否系统管理员（必须严格为 true） */
  isSystemAdmin?: boolean;
  /** 是否开启多租户（必须严格为 true） */
  enableTenant?: boolean;
}

type AccountKey = 'profile' | 'security' | 'tenants';

const ACCOUNT_ROUTES: Record<AccountKey, { path: string; labelKey: string; icon: UserNavIcon }> = {
  profile: { path: '/profile', labelKey: 'userNav.accountProfile', icon: 'user' },
  security: { path: '/profile/security', labelKey: 'userNav.accountSecurity', icon: 'lock' },
  tenants: { path: '/profile/tenants', labelKey: 'userNav.accountTenants', icon: 'shop' },
};

const USER_ROUTES: ReadonlyArray<{
  key: string;
  labelKey: string;
  icon: UserNavIcon;
  path: string;
  fixedQuery?: Record<string, string>;
}> = [
  { key: 'basic', labelKey: 'userNav.detail', icon: 'user', path: '/Admin/User/Detail' },
  { key: 'binds', labelKey: 'userNav.binds', icon: 'link', path: '/Admin/UserConnect' },
  { key: 'tokens', labelKey: 'userNav.tokens', icon: 'key', path: '/Admin/UserToken' },
  { key: 'oauth', labelKey: 'userNav.oauth', icon: 'clock-circle', path: '/Admin/OAuthLog' },
  { key: 'logs', labelKey: 'userNav.logs', icon: 'file-text', path: '/Admin/Log' },
  { key: 'notices', labelKey: 'userNav.notices', icon: 'bell', path: '/Admin/NotificationRecord', fixedQuery: { channel: 'InApp' } },
];

/** 把不确定的标量输入转成字符串（数组只取第一项）。 */
function scalar(value: unknown): unknown {
  if (Array.isArray(value)) return value[0];
  return value;
}

/**
 * 解析正整数用户编号。
 *
 * 只接受十进制安全正整数或纯数字字符串；拒绝 0、负数、小数、科学计数法、
 * 十六进制、前导/尾随其他字符和超出安全整数范围的值。
 */
export function parseUserId(value: unknown): number {
  const raw = scalar(value);
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : 0;
  }
  if (typeof raw !== 'string') return 0;
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return 0;
  const parsed = Number(text);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
}

/** 路径归一为小写、去连字符/下划线的斜杠段。 */
function pathKey(path: string): string {
  return String(path ?? '')
    .split(/[?#]/)[0]
    .split('/')
    .filter(Boolean)
    .map((segment) => segment.toLowerCase().replace(/[-_]/g, ''))
    .join('/');
}

/** 识别本人账户路径。 */
export function resolveAccountKey(path: string): AccountKey | null {
  const key = pathKey(path);
  if (key === 'profile') return 'profile';
  if (key === 'profile/security') return 'security';
  if (key === 'profile/tenants') return 'tenants';
  return null;
}

/** 识别管理员查看用户相关路径，返回应激活的导航键。 */
export function resolveUserRouteKey(path: string): string | null {
  const key = pathKey(path);
  if (
    key === 'admin/user/detail' ||
    key.startsWith('admin/user/detail/') ||
    key === 'admin/userdetail' ||
    key.startsWith('admin/userdetail/')
  ) {
    return 'basic';
  }
  if (
    key === 'admin/user/edit' ||
    key.startsWith('admin/user/edit/') ||
    key === 'admin/useredit' ||
    key.startsWith('admin/useredit/')
  ) {
    return 'basic';
  }
  if (key === 'admin/userconnect') return 'binds';
  if (key === 'admin/usertoken') return 'tokens';
  if (key === 'admin/oauthlog') return 'oauth';
  if (key === 'admin/log') return 'logs';
  if (key === 'admin/notificationrecord') return 'notices';
  return null;
}

/**
 * 解析当前页面的目标用户编号。
 *
 * 优先级：路由参数 id → 路径里的 /Detail/:id 或 /Edit/:id → 查询 userId
 * → 仅 Detail / Edit 的查询 Id / id。关联列表页的普通记录 id 不会被当成用户编号。
 */
export function resolveTargetUserId(input: Pick<UserNavInput, 'path' | 'query' | 'params'>): number {
  const fromParam = parseUserId(input.params?.['id']);
  if (fromParam) return fromParam;

  const key = pathKey(input.path ?? '');
  if (key.startsWith('admin/user/detail/')) {
    const fromPath = parseUserId(key.slice('admin/user/detail/'.length).split('/')[0]);
    if (fromPath) return fromPath;
  }
  if (key.startsWith('admin/userdetail/')) {
    const fromPath = parseUserId(key.slice('admin/userdetail/'.length).split('/')[0]);
    if (fromPath) return fromPath;
  }
  if (key.startsWith('admin/user/edit/')) {
    const fromPath = parseUserId(key.slice('admin/user/edit/'.length).split('/')[0]);
    if (fromPath) return fromPath;
  }
  if (key.startsWith('admin/useredit/')) {
    const fromPath = parseUserId(key.slice('admin/useredit/'.length).split('/')[0]);
    if (fromPath) return fromPath;
  }

  const fromUserId = parseUserId(input.query?.['userId']);
  if (fromUserId) return fromUserId;

  const isUserObjectPath =
    key === 'admin/user/detail' ||
    key.startsWith('admin/user/detail/') ||
    key === 'admin/userdetail' ||
    key.startsWith('admin/userdetail/') ||
    key === 'admin/user/edit' ||
    key.startsWith('admin/user/edit/') ||
    key === 'admin/useredit' ||
    key.startsWith('admin/useredit/');
  if (isUserObjectPath) {
    return parseUserId(input.query?.['Id']) || parseUserId(input.query?.['id']);
  }
  return 0;
}

/**
 * 构造用户导航模型。
 *
 * 返回 null 表示当前位置没有可展示的用户导航。安全边界：
 * - 查询参数中的 userId 只对 isSystemAdmin === true 生效；
 * - 无身份字段、非系统管理员或目标编号无效时不生成管理员上下文；
 * - 本人账户路径与管理员上下文互斥，只保留一个导航模型。
 */
export function buildUserNavModel(input: UserNavInput): UserNavModel | null {
  const accountKey = resolveAccountKey(input.path);
  if (accountKey) {
    const showTenants = input.enableTenant === true || accountKey === 'tenants';
    const keys: AccountKey[] = showTenants ? ['profile', 'security', 'tenants'] : ['profile', 'security'];
    return {
      kind: 'account',
      targetId: 0,
      items: keys.map((key) => {
        const route = ACCOUNT_ROUTES[key];
        return {
          key,
          labelKey: route.labelKey,
          icon: route.icon,
          path: route.path,
          query: {},
          active: key === accountKey,
        };
      }),
    };
  }

  const activeKey = resolveUserRouteKey(input.path);
  if (!activeKey) return null;

  const targetId = resolveTargetUserId(input);
  if (!targetId) return null;
  if (input.isSystemAdmin !== true) return null;

  return {
    kind: 'user',
    targetId,
    items: USER_ROUTES.map((route) => ({
      key: route.key,
      labelKey: route.labelKey,
      icon: route.icon,
      path: route.path,
      query: { ...(route.fixedQuery ?? {}), [route.key === 'basic' ? 'Id' : 'userId']: String(targetId) },
      active: route.key === activeKey,
    })),
  };
}
