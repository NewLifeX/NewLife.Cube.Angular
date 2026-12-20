import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import type { MenuItem } from '@newlifex/cube';
import { menuIconName, shouldOpenInNewWindow } from '../utils/menu-icon';
import { normalizeLegacyMenuUrl } from '../utils/menu-url';

/**
 * 递归菜单项。
 *
 * 必须渲染在 `nz-menu` 内部（由父级菜单元素提供 `NzMenuService`）；
 * 用 `ng-template` 转发菜单会脱离 `nz-menu` 的元素注入器，导致 submenu 抛 NG0201。
 */
@Component({
  selector: 'app-menu-items',
  standalone: true,
  imports: [RouterLink, NzMenuModule, NzIconModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @for (item of menus; track item.id) {
      @if (item.children?.length) {
        <li
          nz-submenu
          [nzTitle]="item.displayName || item.name"
          [nzIcon]="menuIcon(item.icon, item.name)"
          [nzOpen]="openIds.has(item.id)"
          (nzOpenChange)="openChange.emit({ id: item.id, open: $event })"
        >
          <app-menu-items
            [menus]="item.children!"
            [openIds]="openIds"
            (openChange)="openChange.emit($event)"
            (itemClick)="itemClick.emit()"
          />
        </li>
      } @else if (opensInNewWindow(item)) {
        <li nz-menu-item>
          <a [href]="routeUrl(item)" target="_blank" rel="noopener noreferrer">
            <span nz-icon [nzType]="menuIcon(item.icon, item.name)"></span>
            <span>{{ item.displayName || item.name }}</span>
          </a>
        </li>
      } @else {
        <li nz-menu-item [routerLink]="routeUrl(item)" [nzMatchRouter]="true" (click)="itemClick.emit()">
          <span nz-icon [nzType]="menuIcon(item.icon, item.name)"></span>
          <span>{{ item.displayName || item.name }}</span>
        </li>
      }
    }
  `,
})
export class MenuItemsComponent {
  /** 当前层级菜单 */
  @Input() menus: MenuItem[] = [];
  /** 已展开的菜单节点 Id */
  @Input() openIds = new Set<number>();
  /** 展开/收起事件 */
  @Output() openChange = new EventEmitter<{ id: number; open: boolean }>();
  /** 叶子菜单点击（用于关闭移动端抽屉） */
  @Output() itemClick = new EventEmitter<void>();

  get menuIcon() {
    return menuIconName;
  }

  opensInNewWindow(item: MenuItem): boolean {
    return shouldOpenInNewWindow(item);
  }

  /** 历史根路径前缀的菜单地址统一成 Angular 路由可用的路径 */
  routeUrl(item: MenuItem): string {
    return normalizeLegacyMenuUrl(item.url);
  }
}
