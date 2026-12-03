import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';

/** 错误页：403 无权限 / 404 页面不存在 */
@Component({
  selector: 'app-error-page',
  standalone: true,
  imports: [CommonModule, RouterLink, NzButtonModule],
  template: `
    <div class="error-page">
      <div class="code">{{ status }}</div>
      <h2>{{ title }}</h2>
      <p>{{ message }}</p>
      <div class="actions">
        <a nz-button routerLink="/home">返回首页</a>
        <button nz-button nzType="primary" (click)="goLogin()">重新登录</button>
      </div>
    </div>
  `,
  styles: [
    `
      .error-page {
        max-width: 560px;
        margin: 12vh auto 0;
        text-align: center;
      }
      .code {
        font-size: 72px;
        font-weight: 700;
        color: var(--cube-text-secondary);
        line-height: 1;
      }
      h2 {
        margin: 16px 0 8px;
      }
      p {
        color: var(--cube-text-secondary);
      }
      .actions {
        display: flex;
        justify-content: center;
        gap: 8px;
        margin-top: 20px;
      }
    `,
  ],
})
export class ErrorPageComponent implements OnInit {
  status = 404;
  title = '页面不存在';
  message = '请求的页面不存在，或已被移动到其它位置。';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
  ) {}

  ngOnInit() {
    const status = Number(this.route.snapshot.paramMap.get('status') ?? 404) || 404;
    this.status = status;
    if (status === 403) {
      this.title = '没有访问权限';
      this.message = '当前账号无权访问该页面，请联系管理员分配权限。';
    } else if (status === 401) {
      this.title = '登录已失效';
      this.message = '登录状态已过期，请重新登录后继续。';
    }
  }

  goLogin() {
    void this.router.navigate(['/login'], { queryParams: { redirect: '/home' } });
  }
}
