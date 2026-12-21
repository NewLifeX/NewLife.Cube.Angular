/**
 * 皮肤增强逻辑单元测试：错误分流、OAuth 回跳、激活、导入结果、通知流、权限树、
 * 菜单图标、XSS 清理与上传限制、列表单元格规则、词表与 RTL。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiError } from '@newlifex/cube';
import type { DataField, MenuItem } from '@newlifex/cube';
import {
  extractCaptchaChallenge,
  extractMfaChallenge,
  fieldErrorsOf,
  isNetworkError,
  resolveError,
  retryAfterOf,
} from '../src/app/utils/http.ts';
import { hasOAuthCallback, parseOAuthCallback } from '../src/app/utils/oauth.ts';
import { guessChannel, maskAccount, parseActivateParams } from '../src/app/utils/activate.ts';
import { isImportSuccess, normalizeImportResult, parseImportMessage } from '../src/app/utils/import-result.ts';
import {
  normalizeNotification,
  normalizeUnreadCount,
  parseStreamEvent,
  splitStreamBuffer,
  buildDevicePayload,
  notifyTimeGroup,
} from '../src/app/utils/notify.ts';
import {
  buildPermissionString,
  buildPermissionTree,
  nodeCheckState,
  normalizeGranted,
  parsePermissionString,
  togglePermission,
  type PermissionNode,
} from '../src/app/utils/permission-tree.ts';
import { filterVisibleMenus, isExternalMenuUrl, menuIconName, shouldOpenInNewWindow } from '../src/app/utils/menu-icon.ts';
import { isSafeUrl, sanitizeHtml, validateUpload, fileExtension } from '../src/app/utils/sanitize.ts';
import {
  buildEnableBody,
  canToggleEnableField,
  cellText,
  formatGmk,
  formatPercent,
  formatTimeSpan,
  isEnableField,
  linkTemplateHasValue,
  resolveCellKind,
  rowClassOf,
} from '../src/app/utils/cell.ts';
import { browserLanguage, dirOf, findLanguage, isRtl, normalizeLang, translate } from '../src/app/utils/i18n.ts';
import { normalizeColumnPrefs, applyColumnPrefs } from '../src/app/utils/columns.ts';

describe('HTTP 错误归一', () => {
  it('识别 MFA 业务码与令牌', () => {
    const error = new ApiError({ code: -7, message: 'mfa_required:abc', data: { mfaToken: 'abc' } });
    assert.equal(extractMfaChallenge(error), 'abc');
    assert.equal(extractMfaChallenge(new Error('no challenge')), '');
  });

  it('识别图形验证码业务码', () => {
    const error = new ApiError({ code: -6, message: '需要验证码', data: { captchaId: 'c1', image: '<svg></svg>' } });
    const challenge = extractCaptchaChallenge(error);
    assert.equal(challenge?.captchaId, 'c1');
    assert.equal(challenge?.image, '<svg></svg>');
    assert.equal(extractCaptchaChallenge(new Error('other')), null);
  });

  it('429 归为限流并读取 Retry-After', () => {
    const error = new ApiError({ code: 429, message: 'too many', data: { retryAfter: 30 } });
    const resolved = resolveError(error);
    assert.equal(resolved.kind, 'rate-limit');
    assert.equal(resolved.retryAfter, 30);
  });

  it('401/403/404 分类', () => {
    assert.equal(resolveError(new ApiError({ code: 401, message: 'x' })).kind, 'unauthorized');
    assert.equal(resolveError(new ApiError({ code: 403, message: 'x' })).kind, 'forbidden');
    assert.equal(resolveError(new ApiError({ code: 404, message: 'x' })).kind, 'not-found');
  });

  it('字段错误与网络错误', () => {
    const error = new ApiError({ code: 400, message: 'bad', fieldErrors: [{ field: 'Name', message: '必填' }] });
    assert.deepEqual(fieldErrorsOf(error), [{ field: 'Name', message: '必填' }]);
    assert.equal(isNetworkError({ code: 'ERR_NETWORK' }), true);
    assert.equal(retryAfterOf({ response: { headers: { 'retry-after': '12' } } }), 12);
  });

  it('HTTP 错误优先展示响应体里的服务端消息', () => {
    const error = {
      isAxiosError: true,
      message: 'Request failed with status code 400',
      response: { status: 400, data: { code: 400, message: '租户不存在' } },
    };
    assert.equal(resolveError(error).message, '租户不存在');
    assert.equal(resolveError(error).kind, 'business');
  });
});

describe('OAuth 回跳解析', () => {
  it('片段令牌进入已绑定登录', () => {
    const parsed = parseOAuthCallback('https://x/login#token=t1&provider=github');
    assert.equal(parsed.accessToken, 't1');
    assert.equal(parsed.provider, 'github');
    assert.equal(parsed.cleanUrl, 'https://x/login');
  });

  it('未绑定令牌进入回跳注册', () => {
    const parsed = parseOAuthCallback('/login?oauthToken=p1');
    assert.equal(parsed.oauthToken, 'p1');
    assert.equal(hasOAuthCallback('/login?oauthToken=p1'), true);
  });

  it('错误回跳保留描述', () => {
    const parsed = parseOAuthCallback('/login?error=access_denied&error_description=拒绝');
    assert.equal(parsed.error, 'access_denied');
    assert.equal(parsed.errorDescription, '拒绝');
  });
});

describe('激活参数', () => {
  it('解析链接参数并猜测渠道', () => {
    const params = parseActivateParams('?token=t1&account=a@b.com&channel=Mail');
    assert.equal(params.token, 't1');
    assert.equal(params.account, 'a@b.com');
    assert.equal(params.channel, 'Mail');
    assert.equal(guessChannel('13800001111'), 'Sms');
  });

  it('账号脱敏', () => {
    assert.equal(maskAccount('a@b.com'), 'a***@b.com');
    assert.equal(maskAccount('13800001111'), '138****1111');
  });
});

describe('导入结果', () => {
  it('解析成功/失败行', () => {
    assert.deepEqual(parseImportMessage('成功 10 行，失败 2 行'), { success: 10, failed: 2 });
    const result = normalizeImportResult({ code: 0, data: { success: 10, failed: 2, errors: ['第3行：名称不能为空'] } });
    assert.equal(result.success, 10);
    assert.equal(result.failed, 2);
    assert.equal(result.errors[0].line, 3);
    assert.equal(isImportSuccess(result), false);
  });

  it('字符串与纯数字响应', () => {
    assert.equal(normalizeImportResult({ code: 0, data: 5 }).success, 5);
    assert.equal(normalizeImportResult({ code: 0, message: '成功 3 行' }).success, 3);
  });
});

describe('通知数据', () => {
  it('归一未读数与条目', () => {
    assert.equal(normalizeUnreadCount({ count: 7 }), 7);
    const item = normalizeNotification({ id: 1, title: 'A', read: false, category: 'System' });
    assert.equal(item?.id, 1);
    assert.equal(item?.read, false);
  });

  it('解析 SSE 事件与缓冲区', () => {
    const count = parseStreamEvent('event: count\ndata: {"count":3}');
    assert.equal(count.type, 'count');
    assert.equal(count.count, 3);
    const notify = parseStreamEvent('event: notification\ndata: {"id":9,"title":"T"}');
    assert.equal(notify.type, 'notification');
    assert.equal(notify.item?.id, 9);
    const { blocks, rest } = splitStreamBuffer('event: count\ndata: {"count":1}\n\nevent: x');
    assert.equal(blocks.length, 1);
    assert.equal(rest, 'event: x');
  });

  it('设备载荷与时间分组', () => {
    const payload = buildDevicePayload('web');
    assert.equal(payload.platform, 'web');
    assert.ok(payload.deviceId.length > 0);
    assert.equal(notifyTimeGroup(new Date().toISOString()), 'today');
  });
});

describe('权限树', () => {
  const tree: PermissionNode[] = [
    {
      id: 1,
      name: 'Root',
      displayName: '根',
      flags: [{ value: 1, name: '查看' }, { value: 2, name: '新增' }],
      granted: 1,
      children: [
        {
          id: 2,
          name: 'Child',
          displayName: '子',
          flags: [{ value: 1, name: '查看' }, { value: 2, name: '新增' }],
          granted: 0,
          children: [],
        },
      ],
    },
  ];

  it('勾选父节点联动子节点', () => {
    let roots = buildPermissionTree(tree);
    roots = togglePermission(roots, 1, 2, true);
    assert.equal(roots[0].mask & 2, 2);
    assert.equal(roots[0].children[0].mask & 2, 2);
    assert.equal(buildPermissionString(roots), '1#3,2#2');
  });

  it('取消子节点后父节点位同步取消', () => {
    let roots = buildPermissionTree(tree);
    roots = togglePermission(roots, 2, 1, false);
    assert.equal(roots[0].mask & 1, 0);
    roots = togglePermission(roots, 2, 1, true);
    assert.equal(roots[0].mask & 1, 1);
  });

  it('半选状态与保存串解析', () => {
    const roots = buildPermissionTree(tree);
    const state = nodeCheckState(roots[0], 2);
    assert.equal(state, 'unchecked');
    const parsed = parsePermissionString('1#3,2#8');
    assert.equal(parsed.get(1), 3);
    assert.equal(parsed.get(2), 8);
    assert.equal(normalizeGranted('add'), 0);
  });
});

describe('菜单图标与可见性', () => {
  it('Element Plus 与 FontAwesome 图标映射', () => {
    assert.equal(menuIconName('Setting'), 'setting');
    assert.equal(menuIconName('el-icon-user'), 'user');
    assert.equal(menuIconName('fa-solid fa-users'), 'team');
    assert.equal(menuIconName('Databoard'), 'database');
    // 菜单库里实际出现的 Element Plus 图标名必须映射到已注册的 ng-zorro 图标
    assert.equal(menuIconName('UserFilled'), 'team');
    assert.equal(menuIconName('CirclePlus'), 'plus-circle');
    assert.equal(menuIconName('DataLine'), 'fund');
    assert.equal(menuIconName(''), 'appstore');
    // 未配置图标时用菜单实体名兜底
    assert.equal(menuIconName('', 'Widget'), 'project');
    assert.equal(menuIconName(undefined, 'CronJob'), 'schedule');
  });

  it('同层级菜单图标互不重复', () => {
    const names = ['Monitor', 'User', 'UserFilled', 'CirclePlus', 'Operation', 'Menu', 'Timer', 'Tools', 'DataBoard', 'Odometer', 'DataLine', 'Star', 'Document', 'Clock'];
    const icons = names.map((name) => menuIconName(name));
    assert.equal(new Set(icons).size, names.length);
    assert.equal(icons.every((icon) => /^[a-z][a-z0-9-]*$/.test(icon)), true);
  });

  it('可见性过滤与外链新窗口', () => {
    const menus = [
      { id: 1, visible: false, children: [{ id: 2, visible: true, children: [] }] },
      { id: 3, visible: true, children: [] },
    ] as unknown as MenuItem[];
    const visible = filterVisibleMenus(menus);
    assert.equal(visible.length, 2);
    assert.equal(isExternalMenuUrl('https://x'), true);
    assert.equal(shouldOpenInNewWindow({ url: '/a', newWindow: true }), true);
    assert.equal(shouldOpenInNewWindow({ url: '/a', newWindow: false }), false);
  });
});

describe('XSS 清理与上传限制', () => {
  it('移除脚本、事件属性与危险协议', () => {
    const html = sanitizeHtml('<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:1">x</a><b>B</b>');
    assert.equal(html.includes('<script'), false);
    assert.equal(html.includes('onclick'), false);
    assert.equal(html.includes('javascript:'), false);
    assert.equal(html.includes('<b>B</b>'), true);
  });

  it('URL 白名单', () => {
    assert.equal(isSafeUrl('https://a'), true);
    assert.equal(isSafeUrl('/a'), true);
    assert.equal(isSafeUrl('javascript:alert(1)'), false);
    assert.equal(isSafeUrl('data:text/html;base64,xxx'), false);
  });

  it('上传类型与大小', () => {
    assert.equal(fileExtension('a.PNG'), '.png');
    assert.equal(validateUpload({ name: 'a.png', size: 1024 }, { accept: ['.png'], maxSizeMB: 1 }).ok, true);
    assert.equal(validateUpload({ name: 'a.exe', size: 1024 }, { accept: ['.png'] }).reason, 'type');
    assert.equal(validateUpload({ name: 'a.png', size: 2 * 1024 * 1024 }, { accept: ['.png'], maxSizeMB: 1 }).reason, 'size');
  });
});

describe('列表单元格', () => {
  it('ItemType 判定', () => {
    assert.equal(resolveCellKind({ name: 'Ok', typeName: 'Boolean' } as DataField), 'boolean');
    assert.equal(resolveCellKind({ name: 'R', dataSource: { '1': 'A' } } as DataField), 'enum');
    assert.equal(resolveCellKind({ name: 'D', typeName: 'DateTime' } as DataField), 'datetime');
    assert.equal(resolveCellKind({ name: 'H', itemType: 'html', typeName: 'String' } as DataField), 'html');
    assert.equal(resolveCellKind({ name: 'U', url: '/x/{Id}' } as DataField), 'link');
    assert.equal(linkTemplateHasValue('/x/{Id}', { Id: 1 }), true);
    assert.equal(linkTemplateHasValue('/x/{Id}', { Id: '' }), false);
    assert.equal(linkTemplateHasValue('/x/{TraceId}', {}), false);
    assert.equal(linkTemplateHasValue('/x/static', {}), true);
  });

  it('格式化', () => {
    assert.equal(cellText({ name: 'Ok', typeName: 'Boolean' } as DataField, true), '是');
    assert.equal(cellText({ name: 'P', typeName: 'String', dataSource: { A: '甲' } } as DataField, 'A'), '甲');
    assert.equal(formatPercent(12.345, 1), '12.3%');
    assert.equal(formatGmk(2048), '2.00K');
    const span = formatTimeSpan(3661, { name: 'T', description: '单位秒' } as DataField);
    assert.equal(span, '1:01:01');
  });

  it('行底色', () => {
    assert.equal(rowClassOf({ rowClass: 'row-warning' }), 'row-warning');
    assert.equal(rowClassOf({ status: 'danger' }, 'Status'), 'row-danger');
  });

  it('行内启停只认 Boolean 类型的 Enable 字段', () => {
    const enable = { name: 'Enable', typeName: 'Boolean' } as DataField;
    assert.equal(isEnableField(enable), true);
    assert.equal(canToggleEnableField(enable, true), true);
    assert.equal(canToggleEnableField(enable, false), false);
    assert.equal(canToggleEnableField({ ...enable, readOnly: true } as DataField, true), false);
    assert.equal(isEnableField({ name: 'Enable', typeName: 'Int32' } as DataField), false);
    assert.equal(isEnableField({ name: 'Finished', typeName: 'Boolean' } as DataField), false);
    assert.deepEqual(buildEnableBody('Id', 7, false), { Id: 7, Enable: false });
  });
});

describe('词表与 RTL', () => {
  it('语言归一与方向', () => {
    assert.equal(normalizeLang('zh'), 'zh-CN');
    assert.equal(normalizeLang('en-GB'), 'en-US');
    assert.equal(normalizeLang('ar'), 'ar-SA');
    assert.equal(isRtl('ar-SA'), true);
    assert.equal(dirOf('zh-TW'), 'ltr');
    assert.equal(findLanguage('ja').code, 'ja-JP');
    assert.equal(typeof browserLanguage(), 'string');
  });

  it('取词与占位符', () => {
    assert.equal(translate('common.save', 'en-US'), 'Save');
    assert.equal(translate('list.selected', 'zh-CN', 3), '已选 3 项');
    assert.equal(translate('missing.key', 'zh-CN'), 'missing.key');
  });
});

describe('列偏好固定列', () => {
  it('归一 fixed 并应用到字段', () => {
    const prefs = normalizeColumnPrefs({ hidden: [], order: ['Name'], fixed: { Name: 'left', Bad: 'x' } });
    assert.deepEqual(prefs.fixed, { Name: 'left' });
    const fields = [{ name: 'Name', typeName: 'String' }] as DataField[];
    const result = applyColumnPrefs(fields, prefs);
    assert.equal(result[0].fixed, 'left');
  });
});
