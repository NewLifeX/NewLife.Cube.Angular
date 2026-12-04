/**
 * Angular 登录流程纯逻辑。
 *
 * 与 Vue/ArcoVue 皮肤共用同一套后端协议：登录结果可能要求图片验证码、MFA 二步验证
 * 或先激活账号，状态判定在这里收敛，组件只负责渲染。
 */

import type { LoginConfig, LoginResult } from '@newlifex/cube';
import { translate } from './i18n.ts';

/** 登录结果分类 */
export type LoginOutcomeKind = 'success' | 'mfa' | 'captcha' | 'activation' | 'error';

/** 登录结果判定 */
export interface LoginOutcome {
  kind: LoginOutcomeKind;
  /** 后端提示消息 */
  message: string;
  /** MFA 临时令牌 */
  mfaToken?: string;
  /** 图片验证码编号 */
  captchaId?: string;
  /** 图片验证码内容（SVG 或地址） */
  captchaImage?: string;
  /** 已发送激活的渠道 */
  channels?: string[];
  /** 脱敏目标 */
  targets?: string[];
  /** 访问令牌 */
  accessToken?: string;
}

/** 登录结果里的扩展字段（后端可能返回但共享类型未声明） */
interface LoginResultExtras {
  mfaToken?: string;
  captchaRequired?: boolean;
  captchaId?: string;
  captchaImage?: string;
  image?: string;
  pendingActivation?: boolean;
  channels?: string[];
  targets?: string[];
}

/** 从登录响应中提取 MFA 临时令牌 */
export function extractMfaToken(message: string | null | undefined, data?: unknown): string {
  const extras = (data ?? {}) as LoginResultExtras;
  if (extras.mfaToken) return String(extras.mfaToken);
  const match = /mfa_required:(\S+)/i.exec(message ?? '');
  return match?.[1] ?? '';
}

/** 登录响应判定 */
export function resolveLoginOutcome(
  res: {
    code?: number;
    message?: string | null;
    data?: unknown;
  },
  lang?: string | null,
): LoginOutcome {
  const message = String(res?.message ?? '');
  const data = (res?.data ?? {}) as LoginResult & LoginResultExtras;

  if (data.captchaRequired || /CaptchaRequired/i.test(message)) {
    return {
      kind: 'captcha',
      message: message || translate('login.errCaptchaImage', lang),
      captchaId: data.captchaId ?? undefined,
      captchaImage: data.captchaImage ?? data.image ?? undefined,
    };
  }

  const mfaToken = extractMfaToken(message, data);
  if (mfaToken) return { kind: 'mfa', message: message || translate('login.errMfaCode', lang), mfaToken };

  if (data.pendingActivation) {
    return {
      kind: 'activation',
      message: message || translate('login.errNotActivated', lang),
      channels: data.channels ?? [],
      targets: data.targets ?? [],
    };
  }

  if (data.accessToken) return { kind: 'success', message: message || translate('login.msgSuccess', lang), accessToken: data.accessToken };

  return { kind: 'error', message: message || translate('login.errLoginFailed', lang) };
}

/** 登录配置能力开关 */
export interface LoginAbilities {
  password: boolean;
  sms: boolean;
  mail: boolean;
  captcha: boolean;
  sendCodeCaptcha: boolean;
  registerEnabled: boolean;
  forgotEnabled: boolean;
  enableTenant: boolean;
  mfaAvailable: boolean;
}

/** 解析登录页能力开关。缺省时密码登录可用，与后端默认值一致 */
export function resolveLoginAbilities(config?: LoginConfig | null): LoginAbilities {
  const login = config?.login;
  const sms = login?.sms === true;
  const mail = login?.mail === true;
  return {
    password: login?.password !== false,
    sms,
    mail,
    captcha: login?.captcha === true,
    sendCodeCaptcha: login?.sendCode === true,
    registerEnabled: config?.register?.enabled === true,
    forgotEnabled: sms || mail,
    enableTenant: config?.enableTenant === true,
    mfaAvailable: config?.security?.mfaAvailable === true,
  };
}

/** 仅允许站内相对地址，防止开放重定向 */
export function resolveLoginRedirect(value: unknown, fallback = '/home'): string {
  const text = Array.isArray(value) ? value[0] : value;
  const target = typeof text === 'string' ? text.trim() : '';
  if (!target) return fallback;
  if (!target.startsWith('/') || target.startsWith('//')) return fallback;
  if (target.startsWith('/login') || target.startsWith('/register')) return fallback;
  return target;
}

const TENANT_KEY = 'cube.angular.tenant';
const LANG_KEY = 'cube.angular.lang';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** 读取租户编码 */
export function loadTenant(): string {
  try {
    return storage()?.getItem(TENANT_KEY) ?? '';
  } catch {
    return '';
  }
}

/** 保存租户编码 */
export function saveTenant(code: string): void {
  try {
    const store = storage();
    if (!store) return;
    if (code) store.setItem(TENANT_KEY, code);
    else store.removeItem(TENANT_KEY);
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 租户请求头 */
export function tenantHeaders(): Record<string, string> {
  const code = loadTenant();
  return code ? { 'X-Tenant': code } : {};
}

/** 读取界面语言 */
export function loadLanguage(): string {
  try {
    return storage()?.getItem(LANG_KEY) ?? '';
  } catch {
    return '';
  }
}

/** 保存界面语言；空串表示跟随浏览器 */
export function saveLanguage(language: string): void {
  try {
    const store = storage();
    if (!store) return;
    if (language) store.setItem(LANG_KEY, language);
    else store.removeItem(LANG_KEY);
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 语言请求头 */
export function languageHeaders(): Record<string, string> {
  const language = loadLanguage();
  return language ? { 'Accept-Language': language } : {};
}
