/**
 * Cron 表达式编辑器的纯逻辑（推荐指标 SPA-34r）。
 *
 * 后端把 Cron 字段标为 `itemType=cron`。这里提供六段拆分、英文星期缩写归一、
 * 常用模板与「人话」预览；星期名称等文案由页面走 i18n 词表，工具层只给词条键。
 */

/** 六段顺序：秒 分 时 日 月 周 */
export const CRON_SEGMENTS = ['second', 'minute', 'hour', 'day', 'month', 'week'] as const;

/** 段名 */
export type CronSegment = (typeof CRON_SEGMENTS)[number];

/** 每段取值范围提示 */
export const CRON_RANGES: Record<CronSegment, string> = {
  second: '0-59',
  minute: '0-59',
  hour: '0-23',
  day: '1-31',
  month: '1-12',
  week: '0-6',
};

/** 星期英文缩写 → 数字（Quartz 约定周一=1） */
const WEEK_TOKENS: Record<string, string> = {
  SUN: '0', MON: '1', TUE: '2', WED: '3', THU: '4', FRI: '5', SAT: '6',
};

/** 数字星期 → 词条键 */
const WEEK_LABEL_KEYS: Record<string, string> = {
  '0': 'cron.weekSun',
  '1': 'cron.weekMon',
  '2': 'cron.weekTue',
  '3': 'cron.weekWed',
  '4': 'cron.weekThu',
  '5': 'cron.weekFri',
  '6': 'cron.weekSat',
};

/** 常用模板：名称为词条键，值为六段表达式 */
export const CRON_PRESETS: ReadonlyArray<{ key: string; value: string }> = [
  { key: 'cron.presetEveryMinute', value: '* * * * * *' },
  { key: 'cron.presetEvery5Minutes', value: '0 */5 * * * *' },
  { key: 'cron.presetEveryHour', value: '0 0 * * * *' },
  { key: 'cron.presetEveryDay9', value: '0 0 9 * * *' },
  { key: 'cron.presetWorkday9', value: '0 0 9 ? * 1-5' },
  { key: 'cron.presetMonday9', value: '0 0 9 ? * 1' },
  { key: 'cron.presetMonthly1', value: '0 0 0 1 * *' },
];

/**
 * 把英文星期缩写替换成数字，其它 token 原样保留。
 *
 * 只在第 6 段（周）替换，大小写不敏感；无法识别的单词保持不变，避免误改月名。
 *
 * @param input 原始表达式
 * @returns 归一后的表达式（段间单空格）
 */
export function normalizeCron(input: string): string {
  return (input ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part, index) =>
      index === 5 ? part.replace(/[A-Za-z]+/g, (word) => WEEK_TOKENS[word.toUpperCase()] ?? word) : part,
    )
    .join(' ');
}

/** 按段拆表达式，缺失段补 `*` */
export function splitCron(input: string): string[] {
  const parts = (input ?? '').trim().split(/\s+/).filter(Boolean);
  return CRON_SEGMENTS.map((_, index) => parts[index] ?? '*');
}

/** 段数是否足够（六段） */
export function isCronComplete(input: string): boolean {
  return (input ?? '').trim().split(/\s+/).filter(Boolean).length === 6;
}

/** 拼接各段 */
export function joinCron(segments: string[]): string {
  return CRON_SEGMENTS.map((_, index) => (segments[index] ?? '').trim() || '*').join(' ');
}

/** 星期值 → 词条键；非数字返回 undefined */
export function weekLabelKey(value: string): string | undefined {
  return WEEK_LABEL_KEYS[(value ?? '').trim()];
}

/** 翻译函数（只用到取词与占位符） */
export type CronTranslate = (key: string, ...args: unknown[]) => string;

/** 把一段翻译成人话：覆盖通配、步进、区间、枚举几种常见写法 */
function describeSegment(segment: CronSegment, value: string, t: CronTranslate): string {
  if (segment === 'week' && value === '?') return t('cron.anyWeek');

  const unit = t(`cron.unit.${segment}`);
  if (value === '*') return t('cron.everyUnit', unit);
  if (value === '?') return t('cron.anyUnit', unit);

  const step = /^\*\/(\d+)$/.exec(value);
  if (step) return t('cron.everyStep', step[1], unit);

  const range = /^(\S+)-(\S+)$/.exec(value);
  if (range) {
    const from = segment === 'week' ? weekText(range[1], t) : range[1];
    const to = segment === 'week' ? weekText(range[2], t) : range[2];
    return t('cron.rangeUnit', from, to, unit);
  }

  const list = value.split(',');
  if (list.length > 1) {
    const names = list.map((item) => (segment === 'week' ? weekText(item, t) : item));
    return t('cron.listUnit', names.join(' / '), unit);
  }

  if (segment === 'week') return weekText(value, t);
  return t('cron.atUnit', value, unit);
}

/** 星期的「周一」整词；未识别时原样返回 */
function weekText(value: string, t: CronTranslate): string {
  const key = weekLabelKey(value);
  return key ? t(key) : value;
}

/**
 * 生成人话预览。
 *
 * @param input 表达式（可含英文星期缩写）
 * @param t 取词函数
 * @returns 预览文本；段数不足时返回空串（由页面提示不完整）
 */
export function describeCron(input: string, t: CronTranslate): string {
  if (!isCronComplete(input)) return '';
  const segments = splitCron(normalizeCron(input));
  return segments.map((value, index) => describeSegment(CRON_SEGMENTS[index], value, t)).join(t('cron.joiner'));
}

/**
 * 提交前归一。
 *
 * 星期缩写转数字，缺失段补 `*`；空表达式保持空串，交给必填校验。
 *
 * @param input 输入表达式
 * @returns 可提交的表达式
 */
export function toCronSubmitValue(input: string): string {
  const text = (input ?? '').trim();
  if (!text) return '';
  const normalized = normalizeCron(text);
  return isCronComplete(normalized) ? joinCron(splitCron(normalized)) : normalized;
}
