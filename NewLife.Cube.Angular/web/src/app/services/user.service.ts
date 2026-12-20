import { clearPageMetaCache, createApiClient, createRequest, findMenu, getMenuPermission as resolveMenuPermission, parsePermissionString } from '@newlifex/cube';
import { Injectable, signal, computed } from '@angular/core';
import type { LoginResult, MenuItem, PasswordLoginOptions, UserInfo } from '@newlifex/cube';
import { ApiService, UNAUTHORIZED_EVENT } from './api.service';
import { PrefsService } from './prefs.service';
import { languageHeaders, saveTenant, tenantHeaders } from '../utils/auth';
import { buildSwitchTenantRequest, normalizeTenantResult, type TenantMembershipResult } from '../utils/tenant';
import { clearRefreshToken, revokeRefreshSession, storeLoginRefreshToken } from '../utils/token-refresh';

/** 本次登录的刷新会话选项 */
export interface LoginSessionOptions {
  /** 是否勾选记住我或具备服务端刷新凭据 */
  remember?: boolean;
  /** 刷新令牌归属用户名 */
  username?: string;
}

@Injectable({ providedIn: 'root' })
export class UserService {
  private _user = signal<UserInfo | null>(null);
  private _menus = signal<MenuItem[]>([]);
  private readonly request: ReturnType<typeof createRequest>;

  readonly user = this._user.asReadonly();
  readonly menus = this._menus.asReadonly();
  readonly isLoggedIn = computed(() => !!this._user());
  readonly displayName = computed(() => this._user()?.displayName || this._user()?.name || '');

  constructor(
    private api: ApiService,
    private prefs: PrefsService,
  ) {
    // 租户接口使用独立请求客户端：不注册 onResponseError，避免页面/顶栏与全局 cube:http-error
    // 重复提示；HTTP 400/403/5xx/网络错误统一由租户调用点按真实响应消息提示。
    const client = createApiClient({
      baseURL: '',
      tokenManager: this.api.api.tokenManager,
      additionalRequestHeaders: () => ({ ...languageHeaders(), ...tenantHeaders() }),
      onUnauthorized: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
      },
    });
    this.request = createRequest(client);
  }

  /** 保存登录令牌（所有登录分支共用） */
  saveToken(result: LoginResult | null | undefined, options?: LoginSessionOptions): boolean {
    if (!result?.accessToken) return false;
    this.api.api.tokenManager.setToken(result.accessToken, result.expireIn);
    storeLoginRefreshToken(result.refreshToken, options?.remember === true, options?.username);
    return true;
  }

  /** 密码登录：自动 Challenge 加密，成功后保存令牌并刷新用户与菜单 */
  async login(username: string, password: string, opts?: PasswordLoginOptions) {
    const res = await this.api.user.loginWithPassword(username, password, opts);
    if (res.data?.accessToken) {
      await this.afterLogin(res.data, { remember: opts?.remember === true, username });
    }
    return res;
  }

  /** 验证码登录（手机/邮箱） */
  async loginByCode(username: string, code: string, category: 'mobile' | 'mail') {
    const res = await this.api.user.login({ username, password: code, category });
    if (res.data?.accessToken) await this.afterLogin(res.data, { remember: true, username });
    return res;
  }

  /** 登录成功后的统一处理 */
  async afterLogin(result: LoginResult, options?: LoginSessionOptions) {
    this.saveToken(result, options);
    clearPageMetaCache();
    // 令牌已保存，用户信息/菜单失败不阻断进入系统
    await this.fetchUserInfo().catch(() => undefined);
    await this.fetchMenus().catch(() => undefined);
  }

  async logout() {
    try {
      await this.api.user.logout();
    } catch {
      /* 令牌已失效时仍清理本地状态 */
    }
    this.api.api.tokenManager.clearToken();
    revokeRefreshSession();
    clearRefreshToken();
    saveTenant('');
    this._user.set(null);
    this._menus.set([]);
    clearPageMetaCache();
    this.prefs.clear();
  }

  async fetchUserInfo() {
    const res = await this.api.user.info();
    if (res.data) this._user.set(res.data);
  }

  async fetchMenus() {
    const res = await this.api.menu.getMenuTree();
    if (res.data) this._menus.set(res.data);
  }

  /** 读取当前用户的全部租户成员关系（含停用关系与停用租户） */
  async fetchTenants(): Promise<TenantMembershipResult> {
    const res = await this.request<TenantMembershipResult>({ url: '/Auth/Tenants', method: 'get' });
    return normalizeTenantResult(res.data);
  }

  /**
   * 切换租户，成功后整页刷新以重新拉取菜单与数据。
   *
   * 已安装的共享包仍把 tenantId 放在 JSON 请求体中，而后端 [ApiController] 的简单参数
   * 按查询字符串绑定；这里直连请求层按真实契约下发，并清空登录时保存的旧租户头。
   */
  async switchTenant(tenantId: number) {
    const config = buildSwitchTenantRequest(tenantId);
    const res = await this.request<boolean>({ url: '/Auth/SwitchTenant', method: 'post', ...config });
    if (res.code === 0) {
      // 新租户已写入 HttpOnly Cookie；清掉旧租户编码，避免后续请求的 X-Tenant 覆盖 Cookie
      saveTenant('');
      clearPageMetaCache();
      this.prefs.clear();
      window.location.reload();
    }
    return res;
  }

  /** 获取指定路径的菜单权限 */
  getMenuPermission(path: string): Record<string, string> {
    const menu = findMenu(this._menus(), path);
    const perms = resolveMenuPermission(this._menus(), path);
    const info = this._user();
    // 菜单树的 permissions 是“该菜单支持的动作清单”，不代表当前角色的授权位；
    // 用户权限串（menuId#flags）才是真实授权，0/-1 表示未限制，正数按位裁剪
    if (!menu || !info) return perms;
    if (info.isSystemAdmin) return perms;
    if (!info.permission) return {};
    const flags = parsePermissionString(info.permission).get(menu.id);
    if (flags === undefined || flags <= 0) return {};
    const granted: Record<string, string> = {};
    for (const [bit, label] of Object.entries(perms)) {
      const value = Number(bit);
      if (Number.isInteger(value) && value > 0 && (flags & value) === value) granted[bit] = label;
    }
    return granted;
  }
}
