import { Injectable } from '@angular/core';

/**
 * 脏表单登记。
 *
 * 语言切换等全页操作前用它判断是否存在未保存表单，避免直接刷新丢失输入。
 */
@Injectable({ providedIn: 'root' })
export class DirtyStateService {
  private owners = new Map<string, boolean>();

  /** 登记某个表单的脏状态 */
  set(owner: string, dirty: boolean): void {
    if (dirty) this.owners.set(owner, true);
    else this.owners.delete(owner);
  }

  /** 是否有任何未保存表单 */
  get hasDirty(): boolean {
    return this.owners.size > 0;
  }
}
