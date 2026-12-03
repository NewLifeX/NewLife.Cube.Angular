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
