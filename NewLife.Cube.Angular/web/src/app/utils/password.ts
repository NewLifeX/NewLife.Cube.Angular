/**
 * 密码规则校验：读取站点安全策略下发的正则，避免前端硬编码强度要求。
 */

import { translate } from './i18n.ts';

/** 安全策略的可用子集 */
export interface PasswordSecurity {
  /** 是否启用密码复杂度校验 */
  passwordComplexity?: boolean;
  /** 密码强度正则（* 表示无限制） */
  passwordStrength?: string;
}

/** 默认最小长度 */
export const DEFAULT_PASSWORD_MIN_LENGTH = 6;

/** 校验密码强度；通过返回 null */
export function validatePassword(password: string, security?: PasswordSecurity | null, lang?: string | null): string | null {
  const text = password ?? '';
  if (!text) return translate('password.required', lang);

  const pattern = security?.passwordStrength;
  if (security?.passwordComplexity && pattern && pattern !== '*') {
    try {
      const regex = new RegExp(pattern);
      if (!regex.test(text)) return translate('password.strength', lang, pattern);
    } catch {
      /* 非法正则时退化为最小长度校验 */
    }
  }

  if (text.length < DEFAULT_PASSWORD_MIN_LENGTH) return translate('password.minLength', lang, DEFAULT_PASSWORD_MIN_LENGTH);
  return null;
}

/** 校验两次密码一致；通过返回 null */
export function validatePasswordConfirm(password: string, confirm: string, lang?: string | null): string | null {
  if (!confirm) return translate('password.confirmRequired', lang);
  if (password !== confirm) return translate('password.mismatch', lang);
  return null;
}

/** 修改密码表单错误 */
export interface ChangePasswordErrors {
  newPassword?: string;
  newPassword2?: string;
}

/** 校验修改密码表单 */
export function validateChangePassword(
  newPassword: string,
  newPassword2: string,
  security?: PasswordSecurity | null,
  lang?: string | null,
): ChangePasswordErrors {
  const errors: ChangePasswordErrors = {};
  const passwordError = validatePassword(newPassword, security, lang);
  if (passwordError) errors.newPassword = passwordError;
  const confirmError = validatePasswordConfirm(newPassword, newPassword2, lang);
  if (confirmError) errors.newPassword2 = confirmError;
  return errors;
}
