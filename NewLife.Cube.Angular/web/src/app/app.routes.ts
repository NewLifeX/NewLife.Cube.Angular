import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then(m => m.LoginComponent),
  },
  {
    path: 'register',
    loadComponent: () => import('./pages/register/register.component').then(m => m.RegisterComponent),
  },
  {
    path: 'forgot-password',
    loadComponent: () => import('./pages/forgot-password/forgot-password.component').then(m => m.ForgotPasswordComponent),
  },
  // 激活与 OAuth 回跳必须是顶层路由：布局内 `**` 会把它们吞进动态页
  {
    path: 'activate',
    loadComponent: () => import('./pages/activate/activate.component').then(m => m.ActivateComponent),
    data: { title: '账号激活' },
  },
  {
    path: 'oauth/register',
    loadComponent: () =>
      import('./pages/oauth-register/oauth-register.component').then(m => m.OAuthRegisterComponent),
    data: { title: '第三方注册' },
  },
  {
    path: '',
    loadComponent: () => import('./layouts/layout.component').then(m => m.LayoutComponent),
    children: [
      {
        path: 'home',
        loadComponent: () => import('./pages/home/home.component').then(m => m.HomeComponent),
        data: { title: '首页' },
      },
      {
        path: 'notify',
        loadComponent: () => import('./pages/notify/notify.component').then(m => m.NotifyComponent),
        data: { title: '消息中心' },
      },
      {
        path: 'profile',
        loadComponent: () => import('./pages/account/profile.component').then(m => m.ProfileComponent),
        data: { title: '个人资料' },
      },
      {
        path: 'profile/security',
        loadComponent: () => import('./pages/account/security.component').then(m => m.SecurityComponent),
        data: { title: '安全设置' },
      },
      {
        path: 'profile/tenants',
        loadComponent: () => import('./pages/account/profile-tenants.component').then(m => m.ProfileTenantsComponent),
        data: { title: '我的租户' },
      },
      {
        path: 'Admin/User/Detail/:id',
        loadComponent: () => import('./pages/admin/user-detail.component').then(m => m.UserDetailComponent),
        data: { title: '用户详情' },
      },
      {
        path: 'Admin/User/Detail',
        loadComponent: () => import('./pages/admin/user-detail.component').then(m => m.UserDetailComponent),
        data: { title: '用户详情' },
      },
      {
        path: 'Admin/User/Edit/:id',
        loadComponent: () => import('./pages/admin/user-detail.component').then(m => m.UserDetailComponent),
        data: { title: '用户详情' },
      },
      {
        path: 'Admin/User/Edit',
        loadComponent: () => import('./pages/admin/user-detail.component').then(m => m.UserDetailComponent),
        data: { title: '用户详情' },
      },
      {
        path: 'admin/server',
        loadComponent: () => import('./pages/admin/server-info.component').then(m => m.ServerInfoComponent),
        data: { title: '服务器信息' },
      },
      {
        path: 'Admin/Index/Main',
        loadComponent: () => import('./pages/admin/server-info.component').then(m => m.ServerInfoComponent),
        data: { title: '服务器信息' },
      },
      {
        path: 'admin/tenant/:id/members',
        loadComponent: () => import('./pages/admin/tenant-member.component').then(m => m.TenantMemberComponent),
        data: { title: '租户成员' },
      },
      {
        path: 'admin/role/:id/permission',
        loadComponent: () => import('./pages/admin/permission.component').then(m => m.PermissionComponent),
        data: { title: '角色权限' },
      },
      {
        path: 'admin/user/:id/roles',
        loadComponent: () => import('./pages/admin/user-role.component').then(m => m.UserRoleComponent),
        data: { title: '用户角色' },
      },
      {
        path: 'admin/settings/:section',
        loadComponent: () => import('./pages/admin/settings.component').then(m => m.SettingsComponent),
        data: { title: '设置中心' },
      },
      {
        path: 'admin/files',
        loadComponent: () => import('./pages/admin/file-manager.component').then(m => m.FileManagerComponent),
        data: { title: '文件管理' },
      },
      {
        path: 'Admin/File',
        loadComponent: () => import('./pages/admin/file-manager.component').then(m => m.FileManagerComponent),
        data: { title: '文件管理' },
      },
      {
        path: 'admin/tools',
        loadComponent: () => import('./pages/admin/tools.component').then(m => m.ToolsComponent),
        data: { title: '维护工具' },
      },
      {
        path: 'Admin/Db',
        loadComponent: () => import('./pages/admin/db-admin.component').then(m => m.DbAdminComponent),
        data: { title: '数据库管理' },
      },
      {
        path: 'Admin/NotificationSend',
        loadComponent: () => import('./pages/admin/notification-send.component').then(m => m.NotificationSendComponent),
        data: { title: '通知发送' },
      },
      {
        path: 'Admin/Lov',
        loadComponent: () => import('./pages/admin/lov.component').then(m => m.LovAdminComponent),
        data: { title: '值集管理' },
      },
      {
        path: 'error/:status',
        loadComponent: () => import('./pages/error/error.component').then(m => m.ErrorPageComponent),
        data: { title: '错误' },
      },
      {
        path: '**',
        loadComponent: () => import('./pages/dynamic/dynamic-page.component').then(m => m.DynamicPageComponent),
        data: { title: '动态页面' },
      },
    ],
  },
];
