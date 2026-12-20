import { Injectable } from '@angular/core';
import { createCubeApi, type CubeApi } from '@newlifex/cube';
import { languageHeaders, tenantHeaders } from '../utils/auth';
import { createTokenRefreshPolicy } from '../utils/token-refresh';

/** 全局请求事件名 */
export const UNAUTHORIZED_EVENT = 'cube:unauthorized';
export const HTTP_ERROR_EVENT = 'cube:http-error';

/**
 * API 客户端。
 *
 * 令牌只经 Authorization 头下发（共享包处理），SSE 另行使用一次性票据。
 * 401 派发全局事件由壳层跳登录；403/429/网络错误派发事件由壳层提示。
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private _api: CubeApi;

  constructor() {
    const tokenRefresh = createTokenRefreshPolicy({
      getAccessToken: () => this._api.tokenManager.getToken(),
      setAccessToken: (token, expireIn) => this._api.tokenManager.setToken(token, expireIn),
      requestRefresh: async (refreshToken, userName) => {
        const res = await this._api.user.refreshToken({ refreshToken, userName });
        return res.data;
      },
    });
    this._api = createCubeApi({
      baseURL: '',
      tokenRefresh,
      // 服务端按 Accept-Language 解析菜单/元数据/消息语言；X-Tenant 传递多租户编码
      additionalRequestHeaders: () => ({ ...languageHeaders(), ...tenantHeaders() }),
      onUnauthorized: () => {
        if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
      },
      onResponseError: (info) => {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(HTTP_ERROR_EVENT, { detail: info }));
        }
      },
    });
  }

  get api(): CubeApi {
    return this._api;
  }

  get user() { return this._api.user; }
  get menu() { return this._api.menu; }
  get page() { return this._api.page; }
  get config() { return this._api.config; }
  /** 站点配置（/Cube/Site，匿名可访问） */
  get site() { return this._api.site; }
}
