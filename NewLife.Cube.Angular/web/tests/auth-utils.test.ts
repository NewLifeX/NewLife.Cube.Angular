/**
 * 认证与通用格式化纯逻辑单元测试（node --test）。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  resolveLoginAbilities,
  resolveLoginOutcome,
  resolveLoginRedirect,
} from '../src/app/utils/auth.ts';
import { validateChangePassword, validatePassword, validatePasswordConfirm } from '../src/app/utils/password.ts';
import { formatDateTime, formatFieldValue, rowKeyOf } from '../src/app/utils/format.ts';

describe('resolveLoginOutcome', () => {
  it('返回令牌时为成功', () => {
    const outcome = resolveLoginOutcome({ code: 0, data: { accessToken: 't1' } });
    assert.equal(outcome.kind, 'success');
    assert.equal(outcome.accessToken, 't1');
  });

  it('mfa_required 消息提取临时令牌', () => {
    const outcome = resolveLoginOutcome({ code: 0, message: 'mfa_required:abc123', data: {} });
    assert.equal(outcome.kind, 'mfa');
    assert.equal(outcome.mfaToken, 'abc123');
  });

  it('后端返回 captchaRequired 时进入验证码分支', () => {
    const outcome = resolveLoginOutcome({
      code: 0,
      data: { captchaRequired: true, captchaId: 'c1', captchaImage: '<svg></svg>' },
    });
    assert.equal(outcome.kind, 'captcha');
    assert.equal(outcome.captchaId, 'c1');
    assert.equal(outcome.captchaImage, '<svg></svg>');
  });

  it('待激活分支携带渠道', () => {
    const outcome = resolveLoginOutcome({
      code: 0,
      data: { pendingActivation: true, channels: ['mail'], targets: ['a@b.c'] },
    });
    assert.equal(outcome.kind, 'activation');
    assert.deepEqual(outcome.channels, ['mail']);
  });

  it('无令牌且无特殊标记时为失败', () => {
    const outcome = resolveLoginOutcome({ code: 0, message: '', data: {} });
    assert.equal(outcome.kind, 'error');
    assert.equal(outcome.message, '登录失败');
  });
});

describe('resolveLoginAbilities', () => {
  it('缺省配置允许密码登录', () => {
    const abilities = resolveLoginAbilities(null);
    assert.equal(abilities.password, true);
    assert.equal(abilities.sms, false);
    assert.equal(abilities.forgotEnabled, false);
  });

  it('按配置开放短信/邮箱与找回密码', () => {
    const abilities = resolveLoginAbilities({
      enableTenant: true,
      login: { password: false, sms: true, mail: true, captcha: true },
      register: { enabled: true },
      security: { mfaAvailable: true },
    });
    assert.equal(abilities.password, false);
    assert.equal(abilities.forgotEnabled, true);
    assert.equal(abilities.enableTenant, true);
    assert.equal(abilities.registerEnabled, true);
    assert.equal(abilities.mfaAvailable, true);
  });
});

describe('resolveLoginRedirect', () => {
  it('仅允许站内相对地址', () => {
    assert.equal(resolveLoginRedirect('/Admin/User'), '/Admin/User');
    assert.equal(resolveLoginRedirect('https://evil.com'), '/home');
    assert.equal(resolveLoginRedirect('//evil.com'), '/home');
    assert.equal(resolveLoginRedirect('/login'), '/home');
    assert.equal(resolveLoginRedirect(undefined), '/home');
  });
});

describe('密码校验', () => {
  it('按安全策略校验强度', () => {
    assert.equal(validatePassword('abc', null), '密码不少于 6 位');
    assert.equal(validatePassword('abcdef', { passwordComplexity: true, passwordStrength: '^.{8,}$' }), '密码不符合要求（^.{8,}$）');
    assert.equal(validatePassword('abcdefgh', { passwordComplexity: true, passwordStrength: '^.{8,}$' }), null);
  });

  it('两次密码一致', () => {
    assert.equal(validatePasswordConfirm('a', 'b'), '两次密码输入不一致');
    assert.equal(validatePasswordConfirm('a', ''), '请输入确认密码');
    assert.equal(validatePasswordConfirm('a', 'a'), null);
  });

  it('修改密码表单同时校验强度与一致性', () => {
    const errors = validateChangePassword('123', '456', null);
    assert.ok(errors.newPassword);
    assert.ok(errors.newPassword2);
  });
});

describe('格式化', () => {
  it('日期空值与 0001 归零', () => {
    assert.equal(formatDateTime(null), '');
    assert.equal(formatDateTime('0001-01-01 00:00:00'), '');
    assert.equal(formatDateTime('2026-12-03 07:45:00'), '2026-12-03 07:45:00');
  });

  it('按字段类型与字典格式化', () => {
    assert.equal(formatFieldValue({ name: 'Enable', typeName: 'Boolean' }, true), '是');
    assert.equal(formatFieldValue({ name: 'Kind', typeName: 'Int32', dataSource: { '1': '选项一' } }, 1), '选项一');
    assert.equal(formatFieldValue(null, null), '');
  });

  it('主键忽略大小写', () => {
    assert.equal(rowKeyOf({ id: 5 }, 'Id'), 5);
    assert.equal(rowKeyOf({ ID: 6 }, 'Id'), 6);
    assert.equal(rowKeyOf({ name: 'x' }, 'Id'), undefined);
  });
});
