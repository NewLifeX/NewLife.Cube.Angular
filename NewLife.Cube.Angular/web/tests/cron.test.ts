/**
 * Cron 表达式编辑器纯逻辑单元测试（SPA-34r）。
 *
 * 覆盖：分段拆分、星期缩写归一、段数不足提示条件、人话预览与模板。
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CRON_PRESETS,
  describeCron,
  isCronComplete,
  joinCron,
  normalizeCron,
  splitCron,
  toCronSubmitValue,
  weekLabelKey,
} from '../src/app/utils/cron.ts';

/** 用「键:参数」拼出可断言的伪译文 */
const t = (key: string, ...args: unknown[]): string => `${key}(${args.join('|')})`;

describe('Cron 编辑器（SPA-34r）', () => {
  it('六段拆分，缺失段补 *，段数不足可识别', () => {
    assert.deepEqual(splitCron('0 0 9 * * *'), ['0', '0', '9', '*', '*', '*']);
    assert.deepEqual(splitCron('0 0 9'), ['0', '0', '9', '*', '*', '*']);
    assert.deepEqual(splitCron(''), ['*', '*', '*', '*', '*', '*']);
    assert.equal(isCronComplete('0 0 9 * * *'), true);
    assert.equal(isCronComplete('0 0 9'), false);
  });

  it('星期英文缩写归一为数字（仅第 6 段），大小写不敏感', () => {
    assert.equal(normalizeCron('0 0 9 ? * mon'), '0 0 9 ? * 1');
    assert.equal(normalizeCron('0 0 9 ? * MON-FRI'), '0 0 9 ? * 1-5');
    assert.equal(normalizeCron('0 0 9 ? * SUN,SAT'), '0 0 9 ? * 0,6');
    // 前五段出现单词不替换，避免误改
    assert.equal(normalizeCron('0 0 9 * * 5'), '0 0 9 * * 5');
    assert.equal(normalizeCron('  0   0  9 ?  *  WED '), '0 0 9 ? * 3');
  });

  it('提交前归一并补齐六段，空表达式保持空串交给必填校验', () => {
    assert.equal(toCronSubmitValue('0 0 9 ? * MON'), '0 0 9 ? * 1');
    assert.equal(toCronSubmitValue('  '), '');
    assert.equal(joinCron(['0', '', '9']), '0 * 9 * * *');
  });

  it('人话预览覆盖通配、步进、区间与枚举，段数不足返回空串', () => {
    const every = describeCron('0 */5 * * * *', t);
    assert.match(every, /everyStep\(5\|/);
    assert.match(every, /everyUnit\(cron\.unit\.hour/);

    const range = describeCron('0 0 9 ? * MON-FRI', t);
    assert.match(range, /rangeUnit\(cron\.weekMon\(\)\|cron\.weekFri\(\)\|/);

    const anytime = describeCron('0 0 9 * * *', t);
    assert.match(anytime, /everyUnit\(cron\.unit\.day/);
    assert.equal(describeCron('0 0 9', t), '');
  });

  it('常用模板均为六段可执行表达式且带词条键', () => {
    assert.ok(CRON_PRESETS.length >= 5);
    for (const preset of CRON_PRESETS) {
      assert.ok(preset.key.startsWith('cron.preset'), preset.key);
      assert.equal(isCronComplete(preset.value), true, preset.value);
    }
    assert.equal(weekLabelKey('1'), 'cron.weekMon');
    assert.equal(weekLabelKey('9'), undefined);
  });
});
