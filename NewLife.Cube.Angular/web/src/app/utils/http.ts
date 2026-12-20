/**
 * HTTP / 业务错误归一。
 *
 * 共享包把非 0 业务码与 HTTP 失败统一抛成 `ApiError`（携带 code 与完整响应），
 * axios 网络层错误另有 status。皮肤只需要一种错误视图：分类 + 文案 + 重试秒数 + 字段错误。
 */

import { ApiError, type FieldError } from '@newlifex/cube';

/** 错误类别 */
export type ErrorKind =
  | 'unauthorized'
  | 'forbidden'
  | 'not-found'
  | 'rate-limit'
  | 'network'
  | 'server'
  | 'business'
  | 'unknown';

/** 归一化错误 */
export interface ResolvedError {
  kind: ErrorKind;
  /** HTTP 状态码；无响应时为 0 */
  status: number;
  /** 业务码 */
  code: number;
  /** 用户可读消息 */
  message: string;
  /** 限流剩余秒数（>=0，0 表示未知） */
  retryAfter: number;
  /** 字段级错误 */
  fieldErrors: FieldError[];
  /** 是否网络层错误 */
  isNetwork: boolean;
}

/** 判定是否 ApiError（跨打包实例安全：按名称与字段识别） */
export function isApiError(error: unknown): error is ApiError<unknown> {
  if (error instanceof ApiError) return true;
  const value = error as { name?: string; code?: unknown; response?: unknown } | null;
  return !!value && value.name === 'ApiError' && typeof value.code === 'number';
}

/** 从任意错误中取 HTTP 状态码 */
function statusOf(error: unknown): number {
  const value = error as {
    status?: unknown;
    response?: { status?: unknown; data?: unknown };
  } | null;
  const direct = Number(value?.status);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const nested = Number(value?.response?.status);
  if (Number.isFinite(nested) && nested > 0) return nested;
  // ApiError 的业务响应可能把 HTTP 状态码放在 code（Cube 的 429）
  if (isApiError(error) && error.code >= 400) return error.code;
  return 0;
}

/** 从响应头或响应体取重试秒数 */
export function retryAfterOf(error: unknown): number {
  const value = error as {
    retryAfter?: unknown;
    response?: { headers?: Record<string, unknown>; data?: { retryAfter?: unknown; data?: { retryAfter?: unknown } } };
  } | null;
  const candidates = [
    value?.retryAfter,
    value?.response?.headers?.['retry-after'],
    value?.response?.headers?.['Retry-After'],
    value?.response?.data?.retryAfter,
    value?.response?.data?.data?.retryAfter,
  ];
  for (const item of candidates) {
    const seconds = Number(item);
    if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  }
  // ApiError.response 是业务响应，可能带 data.retryAfter
  if (isApiError(error)) {
    const response = error.response as { data?: { retryAfter?: unknown }; retryAfter?: unknown } | undefined;
    const seconds = Number(response?.data?.retryAfter ?? response?.retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) return Math.ceil(seconds);
  }
  return 0;
}

/** 从任意错误中取字段错误 */
export function fieldErrorsOf(error: unknown): FieldError[] {
  if (isApiError(error) && Array.isArray(error.fieldErrors)) return error.fieldErrors;
  const response = (error as { response?: { data?: { fieldErrors?: unknown } } } | null)?.response;
  const list = response?.data?.fieldErrors;
  if (Array.isArray(list)) return list as FieldError[];
  return [];
}

/** 归一化任意错误 */
export function resolveError(error: unknown): ResolvedError {
  const status = statusOf(error);
  const code = isApiError(error) ? Number(error.code) : status >= 400 ? status : 0;
  const responseData = (error as { response?: { data?: { message?: unknown; Message?: unknown } } } | null)?.response?.data;
  const responseMessage =
    typeof responseData?.message === 'string'
      ? responseData.message
      : typeof responseData?.Message === 'string'
        ? responseData.Message
        : '';
  const message =
    responseMessage.trim() ||
    (error instanceof Error && error.message) ||
    (typeof error === 'string' ? error : '') ||
    '';

  let kind: ErrorKind = 'unknown';
  if (code === -1 && !status) kind = 'network';
  else if (status === 401 || code === 401) kind = 'unauthorized';
  else if (status === 403 || code === 403) kind = 'forbidden';
  else if (status === 404 || code === 404) kind = 'not-found';
  else if (status === 429 || code === 429) kind = 'rate-limit';
  else if (status >= 500 || code === 500) kind = 'server';
  else if (code !== 0 || status > 0) kind = 'business';

  return {
    kind,
    status,
    code,
    message,
    retryAfter: kind === 'rate-limit' ? retryAfterOf(error) : 0,
    fieldErrors: fieldErrorsOf(error),
    isNetwork: isNetworkError(error),
  };
}

/** 是否网络层错误（无响应） */
export function isNetworkError(error: unknown): boolean {
  const value = error as { isNetwork?: unknown; code?: unknown; message?: unknown; response?: unknown } | null;
  if (!value) return false;
  if (value.isNetwork === true) return true;
  if (value.code === 'ERR_NETWORK' || value.code === 'ECONNABORTED') return true;
  if (!value.response && isApiError(error) && error.code === -1) return true;
  return typeof value.message === 'string' && /network error|failed to fetch/i.test(value.message);
}

/** MFA 业务码（后端 CubeCode.MfaRequired） */
export const MFA_REQUIRED_CODE = -7;

/** 图形验证码业务码（后端 CubeCode.CaptchaRequired） */
export const CAPTCHA_REQUIRED_CODE = -6;

/** 图形验证码挑战 */
export interface CaptchaChallenge {
  captchaId: string;
  image: string;
  message: string;
}

/**
 * 从登录异常中提取图形验证码挑战。
 * 与 MFA 一样，后端把“需要验证码”作为业务失败返回，共享包抛出 ApiError。
 */
export function extractCaptchaChallenge(error: unknown): CaptchaChallenge | null {
  if (!isApiError(error)) {
    const message = error instanceof Error ? error.message : '';
    return /captcha/i.test(message) ? { captchaId: '', image: '', message } : null;
  }
  const response = error.response as
    | { data?: { captchaRequired?: unknown; captchaId?: unknown; image?: unknown; captchaImage?: unknown } }
    | undefined;
  const data = response?.data;
  if (Number(error.code) !== CAPTCHA_REQUIRED_CODE && data?.captchaRequired !== true) return null;
  return {
    captchaId: String(data?.captchaId ?? ''),
    image: String(data?.image ?? data?.captchaImage ?? ''),
    message: error.message ?? '',
  };
}

/**
 * 从登录异常中提取 MFA 临时令牌。
 *
 * 后端把账密通过后的二步验证需求作为业务失败返回（code=-7，data.mfaToken，
 * message=`mfa_required:{token}`），共享包会抛 ApiError，因此登录页必须在
 * catch 分支识别并进入 MFA 步骤，否则弹窗永远不可达。
 */
export function extractMfaChallenge(error: unknown): string {
  if (!isApiError(error)) {
    const message = error instanceof Error ? error.message : '';
    return /mfa_required:(\S+)/i.exec(message)?.[1] ?? '';
  }
  if (Number(error.code) !== MFA_REQUIRED_CODE && !/mfa_required/i.test(error.message ?? '')) return '';
  const response = error.response as
    | { data?: { mfaToken?: unknown; MfaToken?: unknown }; mfaToken?: unknown }
    | undefined;
  const token = response?.data?.mfaToken ?? response?.data?.MfaToken ?? response?.mfaToken;
  if (typeof token === 'string' && token) return token;
  return /mfa_required:(\S+)/i.exec(error.message ?? '')?.[1] ?? '';
}

/** 错误分类对应的 i18n 键 */
export function errorTitleKey(kind: ErrorKind): string {
  switch (kind) {
    case 'unauthorized':
      return 'error.401';
    case 'forbidden':
      return 'error.403';
    case 'not-found':
      return 'error.404';
    case 'rate-limit':
      return 'error.429';
    case 'server':
      return 'error.500';
    case 'network':
      return 'error.offline';
    default:
      return 'common.tips';
  }
}
