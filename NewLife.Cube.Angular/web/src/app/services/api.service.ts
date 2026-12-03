import { Injectable } from '@angular/core';
import { createCubeApi, type CubeApi } from '@newlifex/cube';
import { languageHeaders, tenantHeaders } from '../utils/auth';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private _api: CubeApi;

  constructor() {
    this._api = createCubeApi({
      baseURL: '',
      // 服务端按 Accept-Language 解析菜单/元数据/消息语言；X-Tenant 传递多租户编码
      additionalRequestHeaders: () => ({ ...languageHeaders(), ...tenantHeaders() }),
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
