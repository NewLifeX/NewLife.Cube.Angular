import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient } from '@angular/common/http';
import { importProvidersFrom } from '@angular/core';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzMessageModule } from 'ng-zorro-antd/message';
import { provideNzI18n, zh_CN } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import {
  AppstoreOutline,
  BulbOutline,
  CheckOutline,
  ClockCircleOutline,
  CloseOutline,
  DashboardOutline,
  DeleteOutline,
  DownOutline,
  DownloadOutline,
  EditOutline,
  EyeOutline,
  FileOutline,
  FolderOutline,
  FullscreenExitOutline,
  FullscreenOutline,
  GlobalOutline,
  HomeOutline,
  LockOutline,
  LogoutOutline,
  MenuFoldOutline,
  MenuOutline,
  MenuUnfoldOutline,
  PlusOutline,
  ReloadOutline,
  SafetyCertificateOutline,
  SearchOutline,
  SettingOutline,
  StarOutline,
  TeamOutline,
  ThunderboltOutline,
  ToolOutline,
  UpOutline,
  UploadOutline,
  UserOutline,
} from '@ant-design/icons-angular/icons';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes),
    provideAnimations(),
    provideHttpClient(),
    provideNzI18n(zh_CN),
    provideNzIcons([
      AppstoreOutline, BulbOutline, CheckOutline, ClockCircleOutline, CloseOutline,
      DashboardOutline, DeleteOutline, DownOutline, DownloadOutline, EditOutline,
      EyeOutline, FileOutline, FolderOutline, FullscreenExitOutline, FullscreenOutline,
      GlobalOutline, HomeOutline, LockOutline, LogoutOutline, MenuFoldOutline,
      MenuOutline, MenuUnfoldOutline, PlusOutline, ReloadOutline,
      SafetyCertificateOutline, SearchOutline, SettingOutline, StarOutline,
      TeamOutline, ThunderboltOutline, ToolOutline, UpOutline, UploadOutline, UserOutline,
    ]),
    importProvidersFrom(NzModalModule, NzMessageModule),
  ],
}).catch((err) => console.error(err));
