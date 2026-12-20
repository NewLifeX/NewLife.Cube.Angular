import { Injectable, computed, signal } from '@angular/core';
import {
  LANGUAGES,
  applyDocumentLanguage,
  browserLanguage,
  dirOf,
  findLanguage,
  isRtl,
  normalizeLang,
  translate,
  type LangCode,
  type LanguageMeta,
  type MessageKey,
} from '../utils/i18n';
import { loadLanguage, saveLanguage } from '../utils/auth';

/** 后端下发的站点语言设置（与 SiteConfig.language 同形） */
export interface SiteLanguageSetting {
  current?: string;
  default?: string;
  locked?: boolean;
  options?: { name?: string; nativeName?: string; englishName?: string }[];
}

/**
 * 界面语言服务。
 *
 * 词表即时切换（不刷新页面），同时把语言写入 localStorage，后续请求经
 * Accept-Language 让后端下发对应语言的菜单/字段/枚举；`html lang/dir` 同步更新，
 * 阿拉伯语自动切换 RTL。
 */
@Injectable({ providedIn: 'root' })
export class I18nService {
  private readonly _lang = signal<LangCode>(this.initialLang());
  private readonly _options = signal<LanguageMeta[]>(LANGUAGES);

  /** 当前语言 */
  readonly lang = this._lang.asReadonly();
  /** 可选语言（可被站点配置扩展） */
  readonly options = this._options.asReadonly();
  /** 是否 RTL */
  readonly rtl = computed(() => isRtl(this._lang()));
  /** 当前书写方向 */
  readonly dir = computed(() => dirOf(this._lang()));
  /** 当前语言元数据 */
  readonly current = computed(() => findLanguage(this._lang()));

  constructor() {
    applyDocumentLanguage(this._lang());
  }

  /** 取词（模板中使用，依赖 lang 信号实现即时切换） */
  t(key: MessageKey | string, ...args: unknown[]): string {
    return translate(key, this._lang(), ...args);
  }

  /** 切换语言：持久化 + 更新文档属性 */
  setLanguage(language?: string | null): void {
    const code = language ? normalizeLang(language) : browserLanguage();
    this._lang.set(code);
    saveLanguage(language ? code : '');
    applyDocumentLanguage(code);
  }

  /** 合并站点下发的语言列表（保留内置翻译） */
  mergeOptions(list?: { name?: string; nativeName?: string; englishName?: string }[] | null): void {
    if (!list?.length) return;
    const merged = list
      .filter((item) => !!item?.name)
      .map((item) => {
        const code = normalizeLang(item.name);
        const builtin = LANGUAGES.find((lang) => lang.code === code);
        return {
          code,
          name: item.name ?? code,
          nativeName: item.nativeName || builtin?.nativeName || item.name || code,
          englishName: item.englishName || builtin?.englishName || item.name || code,
          dir: builtin?.dir ?? (code === 'ar-SA' ? 'rtl' : 'ltr'),
        } satisfies LanguageMeta;
      });
    const seen = new Set<string>();
    const result: LanguageMeta[] = [];
    for (const item of merged) {
      if (seen.has(item.code)) continue;
      seen.add(item.code);
      result.push(item);
    }
    if (result.length) this._options.set(result);
  }

  /**
   * 应用站点默认/锁定语言：URL 无语言时，未显式保存偏好的用户跟随站点。
   *
   * @param language 站点语言设置
   */
  applySiteLanguage(language?: SiteLanguageSetting | null): void {
    if (!language) return;
    const allowed = new Set<LangCode>();
    for (const item of language.options ?? []) {
      const raw = (item?.name ?? '').trim().toLowerCase();
      if (!raw) continue;
      const hit = LANGUAGES.find((lang) => lang.code.toLowerCase() === raw || lang.name.toLowerCase() === raw);
      if (hit) allowed.add(hit.code);
    }
    const pick = (value?: string | null): LangCode | undefined => {
      if (!value) return undefined;
      const code = normalizeLang(value);
      if (allowed.size && !allowed.has(code)) return undefined;
      return code;
    };

    const saved = loadLanguage();
    const target = language.locked
      ? pick(language.current) ?? pick(language.default) ?? pick(browserLanguage())
      : pick(saved) ?? pick(language.current) ?? pick(language.default) ?? pick(browserLanguage());
    if (target && target !== this._lang()) this.setLanguage(target);
  }

  /** 语言对应的后端代码（Accept-Language） */
  get header(): string {
    return this._lang();
  }

  private initialLang(): LangCode {
    const saved = loadLanguage();
    return saved ? normalizeLang(saved) : browserLanguage();
  }
}
