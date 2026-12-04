import { clearPageMetaCache, findMenu, getMenuPermission as resolveMenuPermission, parsePermissionString } from '@newlifex/cube';
import { Injectable, signal, computed } from '@angular/core';
import type { LoginResult, MenuItem, PasswordLoginOptions, UserInfo } from '@newlifex/cube';
import { ApiService } from './api.service';
import { PrefsService } from './prefs.service';

@Injectable({ providedIn: 'root' })
export class UserService {
  private _user = signal<UserInfo | null>(null);
  private _menus = signal<MenuItem[]>([]);

  readonly user = this._user.asReadonly();
  readonly menus = this._menus.asReadonly();
  readonly isLoggedIn = computed(() => !!this._user());
  readonly displayName = computed(() => this._user()?.displayName || this._user()?.name || '');

  constructor(
    private api: ApiService,
    private prefs: PrefsService,
  ) {}

  /** 保存登录令牌（所有登录分支共用） */
  saveToken(result: LoginResult | null | undefined): boolean {
    if (!result?.accessToken) return false;
    this.api.api.tokenManager.setToken(result.accessToken, result.expireIn);
    return true;
  }

  /** 密码登录：自动 Challenge 加密，成功后保存令牌并刷新用户与菜单 */
  async login(username: string, password: string, opts?: PasswordLoginOptions) {
    const res = await this.api.user.loginWithPassword(username, password, opts);
    if (res.data?.accessToken) await this.afterLogin(res.data);
    return res;
  }

  /** 验证码登录（手机/邮箱） */
  async loginByCode(username: string, code: string, category: 'mobile' | 'mail') {
    const res = await this.api.user.login({ username, password: code, category });
    if (res.data?.accessToken) await this.afterLogin(res.data);
    return res;
  }

  /** 登录成功后的统一处理 */
  async afterLogin(result: LoginResult) {
    this.saveToken(result);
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

  /** 切换租户，成功后整页刷新以重新拉取菜单与数据 */
  async switchTenant(tenantId: number) {
    const res = await this.api.user.switchTenant(tenantId);
    if (res.code === 0) {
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
