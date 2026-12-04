/**
 * 界面词表单元测试：11 种语言全量覆盖、占位符一致、真实翻译不回落英文、语言归一与 RTL。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LANGUAGES,
  LOCALE_MESSAGES,
  dirOf,
  isRtl,
  normalizeLang,
  translate,
} from '../src/app/utils/i18n.ts';

/** 目标语言中与英文同形（并非漏译）的词条 */
const SAME_AS_EN = new Set([
  'ja-JP:notify.channel.sms',
  'de-DE:common.detail',
  'de-DE:form.detail',
  'de-DE:layout.title',
  'de-DE:notify.readStatus',
  'de-DE:notify.channel.sms',
  'de-DE:notify.category.System',
  'de-DE:notify.category.Marketing',
  'de-DE:admin.name',
  'de-DE:error.offline',
  'fr-FR:list.statTotal',
  'fr-FR:list.operation',
  'fr-FR:notify.bell',
  'fr-FR:notify.channel.sms',
  'fr-FR:notify.category.Marketing',
  'es-ES:common.no',
  'es-ES:list.statTotal',
  'es-ES:notify.channel.sms',
  'es-ES:notify.category.Marketing',
  'pt-PT:layout.title',
  'pt-PT:list.statTotal',
  'pt-PT:notify.readStatus',
  'pt-PT:notify.channel.sms',
  'pt-PT:notify.category.Marketing',
  'ru-RU:notify.channel.sms',
]);

describe('界面词表', () => {
  it('简体中文与英文为全量词表，其余语言为子集且无空值', () => {
    const keys = Object.keys(LOCALE_MESSAGES['zh-CN']).sort();
    assert.ok(keys.length >= 185, `词条数偏少：${keys.length}`);
    assert.deepEqual(Object.keys(LOCALE_MESSAGES['en-US']).sort(), keys, 'en-US 键集合与 zh-CN 不一致');
    for (const lang of LANGUAGES) {
      const table = LOCALE_MESSAGES[lang.code] as Record<string, string> | undefined;
      assert.ok(table, `${lang.code} 词表缺失`);
      for (const key of Object.keys(table)) {
        assert.ok(keys.includes(key), `${lang.code} 存在未知词条 ${key}`);
        assert.ok(table[key]?.trim(), `${lang.code} 缺少 ${key}`);
      }
      if (lang.code === 'zh-CN' || lang.code === 'en-US') {
        assert.deepEqual(Object.keys(table).sort(), keys, `${lang.code} 键集合不一致`);
      }
    }
  });

  it('占位符与简体中文保持一致的编号集合', () => {
    const placeholders = (text: string) => (text.match(/\{\d+\}/g) ?? []).sort().join(',');
    for (const [key, source] of Object.entries(LOCALE_MESSAGES['zh-CN'])) {
      for (const lang of LANGUAGES) {
        const table = LOCALE_MESSAGES[lang.code] as Record<string, string>;
        if (!(key in table)) continue;
        assert.equal(placeholders(table[key]), placeholders(source), `${lang.code} ${key} 占位符不一致`);
      }
    }
  });

  it('非中英语言为真实翻译，不回退英文', () => {
    const codes = ['ja-JP', 'ko-KR', 'de-DE', 'fr-FR', 'es-ES', 'pt-PT', 'ru-RU', 'ar-SA'] as const;
    for (const code of codes) {
      for (const [key, en] of Object.entries(LOCALE_MESSAGES['en-US'])) {
        if (SAME_AS_EN.has(`${code}:${key}`)) continue;
        if (!(key in (LOCALE_MESSAGES[code] as Record<string, string>))) continue;
        assert.notEqual(translate(key, code), en, `${code} ${key} 仍是英文`);
      }
    }
    assert.equal(translate('common.confirm', 'ja-JP'), '確認');
    assert.equal(translate('common.save', 'de-DE'), 'Speichern');
    assert.equal(translate('common.cancel', 'fr-FR'), 'Annuler');
    assert.equal(translate('error.404', 'ru-RU'), 'Страница не найдена');
  });

  it('缺失词条按 en-US → zh-CN 兜底，不显示 key', () => {
    // 新增词条只补了 zh-CN / en-US，其余语言应回落到英文
    for (const code of ['ja-JP', 'de-DE', 'fr-FR', 'ru-RU', 'ar-SA'] as const) {
      const text = translate('security.changeTitle', code);
      assert.equal(text, 'Change password', `${code} 未回退英文`);
      assert.notEqual(text, 'security.changeTitle');
    }
    assert.equal(translate('security.changeTitle', 'zh-CN'), '修改密码');
    assert.equal(translate('security.changeTitle', 'en-US'), 'Change password');
  });

  it('语言归一与 RTL 方向', () => {
    assert.equal(normalizeLang('zh-Hant'), 'zh-TW');
    assert.equal(normalizeLang('pt-BR'), 'pt-PT');
    assert.equal(normalizeLang('unknown-lang'), 'en-US');
    assert.equal(isRtl('ar'), true);
    assert.equal(isRtl('zh-CN'), false);
    assert.equal(dirOf('ar-SA'), 'rtl');
    assert.equal(dirOf('en-US'), 'ltr');
    assert.equal(LANGUAGES.length, 11);
    assert.ok(LANGUAGES.some((item) => item.code === 'ar-SA' && item.dir === 'rtl'));
  });

  it('占位符按参数替换', () => {
    assert.equal(translate('list.selected', 'zh-TW', 3), '已選 3 項');
    assert.equal(translate('form.required', 'de-DE', 'Title'), 'Title ist erforderlich');
    assert.equal(translate('list.total', 'ja-JP', 5), '全 5 件');
    assert.equal(translate('not-exist', 'zh-CN'), 'not-exist');
  });
});
