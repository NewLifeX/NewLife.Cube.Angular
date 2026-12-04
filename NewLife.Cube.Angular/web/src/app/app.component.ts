import { ChangeDetectionStrategy, Component, effect } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import {
  NzI18nService,
  ar_EG,
  de_DE,
  en_US,
  es_ES,
  fr_FR,
  ja_JP,
  ko_KR,
  pt_PT,
  ru_RU,
  zh_CN,
  zh_TW,
  type NzI18nInterface,
} from 'ng-zorro-antd/i18n';
import { AppService } from './services/app.service';

/** 皮肤语言 → ng-zorro 组件语言 */
const NZ_LOCALES: Record<string, NzI18nInterface> = {
  'zh-CN': zh_CN,
  'zh-TW': zh_TW,
  'en-US': en_US,
  'ja-JP': ja_JP,
  'ko-KR': ko_KR,
  'de-DE': de_DE,
  'fr-FR': fr_FR,
  'es-ES': es_ES,
  'pt-PT': pt_PT,
  'ru-RU': ru_RU,
  'ar-SA': ar_EG,
};

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<router-outlet />`,
})
export class AppComponent {
  constructor(
    appService: AppService,
    i18n: NzI18nService,
  ) {
    appService.initTheme();
    // 语言切换时同步 NG-ZORRO 内置文案（日期、分页、空态），无需刷新页面
    effect(() => {
      const locale = NZ_LOCALES[appService.language()] ?? zh_CN;
      i18n.setLocale(locale);
    });
  }
}
