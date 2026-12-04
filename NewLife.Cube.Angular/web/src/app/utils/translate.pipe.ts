import { Pipe, PipeTransform } from '@angular/core';
import { I18nService } from '../services/i18n.service';

/**
 * 模板取词管道：`{{ 'security.changeTitle' | t }}`。
 *
 * 每次求值都会读取当前语言信号，语言切换后模板立即重新渲染；
 * 词条缺失时按 en-US → zh-CN 兜底，不会把 key 直接显示给用户。
 */
@Pipe({ name: 't', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  constructor(private readonly i18n: I18nService) {}

  /**
   * 取词。
   * @param key 词表键
   * @param args 占位符 {0}/{1} 参数
   */
  transform(key: string, ...args: unknown[]): string {
    return this.i18n.t(key, ...args);
  }
}
