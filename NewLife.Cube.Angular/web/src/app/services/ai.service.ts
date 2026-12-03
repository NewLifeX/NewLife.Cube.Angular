import { Injectable } from '@angular/core';
import { mergeAiFillValues } from '../utils/ai';

/** AI 页面上下文：由列表页写入，AI 助手发送对话时读取 */
export interface AiPageContext {
  page: 'list' | 'form' | 'detail';
  mode: 'add' | 'edit';
  id: number | string;
  query: Record<string, unknown>;
}

/** AI 填表目标：返回值 false 表示当前页面无法接收 */
export type AiFillTarget = (values: Record<string, unknown>) => boolean | void;

@Injectable({ providedIn: 'root' })
export class AiService {
  /** 当前页面上下文（AI 助手读取最新值） */
  readonly pageContext: AiPageContext = { page: 'list', mode: 'add', id: 0, query: {} };

  private targets: AiFillTarget[] = [];

  /** 更新页面上下文 */
  setPageContext(patch: Partial<AiPageContext>): void {
    Object.assign(this.pageContext, patch);
    if (patch.query) this.pageContext.query = { ...patch.query };
  }

  /** 重置为列表页默认上下文 */
  resetPageContext(): void {
    this.pageContext.page = 'list';
    this.pageContext.mode = 'add';
    this.pageContext.id = 0;
    this.pageContext.query = {};
  }

  /** 注册 AI 填表目标（后进先出：多层弹窗只填最上层），返回注销函数 */
  registerFillTarget(target: AiFillTarget): () => void {
    this.targets.push(target);
    return () => {
      const index = this.targets.indexOf(target);
      if (index >= 0) this.targets.splice(index, 1);
    };
  }

  /** 把 AI 生成的字段值应用到最上层表单 */
  applyFillValues(values: Record<string, unknown> | null | undefined): boolean {
    const target = this.targets[this.targets.length - 1];
    if (!target || !values || typeof values !== 'object') return false;
    return target(values) !== false;
  }

  /** 直接合并到模型（无表单接收时的兜底） */
  mergeInto(model: Record<string, unknown>, values: Record<string, unknown>): number {
    return mergeAiFillValues(model, values);
  }
}
