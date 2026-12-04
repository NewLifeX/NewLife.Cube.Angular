import { AfterViewChecked, Component, ElementRef, OnDestroy, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzPageHeaderModule } from 'ng-zorro-antd/page-header';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzIconModule } from 'ng-zorro-antd/icon';
import {
  appendMonitorPoint,
  buildMonitorChart,
  buildWorkbenchView,
  buildWidgetLayout,
  createWidgetLayoutLoader,
  createWorkbenchLoader,
  mergeWidgetsWithLayout,
  moveWidget,
  MONITOR_POLL_INTERVAL,
  type MonitorPoint,
  type WidgetLayoutMap,
  type WorkbenchData,
  type WorkbenchView,
  type WorkbenchWidgetView,
} from '@newlifex/cube';
import { ApiService } from '../../services/api.service';
import { AiService } from '../../services/ai.service';
import { UserService } from '../../services/user.service';
import { I18nService } from '../../services/i18n.service';
import { renderMarkdown } from '../../utils/markdown';
import { sanitizeHtml } from '../../utils/sanitize';
import * as echarts from 'echarts';
import { TranslatePipe } from '../../utils/translate.pipe';

/** 个人信息卡行标签，顺序与共享视图模型一致 */
const PROFILE_LABEL_KEYS = ['profile.loginCount', 'home.profileLastLogin', 'home.profileLoginIp', 'profile.registerTime'];

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    NzCardModule,
    NzStatisticModule,
    NzGridModule,
    NzPageHeaderModule,
    NzButtonModule,
    NzTagModule,
    NzAlertModule,
    NzSpinModule,
    NzEmptyModule,
    NzDescriptionsModule,
    NzIconModule,
    TranslatePipe,
  ],
  template: `
    <nz-spin [nzSpinning]="loading && !view">
      @if (error && !view) {
        <nz-alert nzType="error" [nzMessage]="'home.loadFailedDetail' | t: error" nzShowIcon></nz-alert>
        <button nz-button nzType="primary" style="margin-top: 16px" (click)="load()">{{ 'common.retry' | t }}</button>
      } @else {
        <div class="banner">
          <div>
            <h2>{{ 'home.greetingLine' | t: greeting : (view?.displayName || '-') }}</h2>
            <p class="banner-sub">{{ today }}@if (view?.roleText) { · {{ view!.roleText }} }</p>
          </div>
          <div class="layout-actions">
            @if (canDiagnose) {
              <button nz-button type="button" [nzLoading]="diagnoseLoading" (click)="toggleDiagnose()">
                <span nz-icon nzType="robot"></span>{{ diagnoseVisible ? ('home.collapseDiagnose' | t) : ('home.aiDiagnose' | t) }}
              </button>
            }
            @if (!layoutEditing) {
              <button nz-button (click)="startLayoutEdit()">{{ 'home.editLayout' | t }}</button>
            } @else {
              <button nz-button [nzLoading]="savingLayout" (click)="saveLayoutChanges()">{{ 'common.save' | t }}</button>
              <button nz-button [nzLoading]="savingLayout" (click)="resetLayoutChanges()">{{ 'common.reset' | t }}</button>
              <button nz-button nzType="text" (click)="cancelLayoutEdit()">{{ 'home.done' | t }}</button>
            }
            <button nz-button [nzLoading]="loading" (click)="reload()">{{ 'register.captchaRefresh' | t }}</button>
          </div>
        </div>

        @if (diagnoseVisible) {
          <nz-card [nzTitle]="'ai.diagnose' | t" nzSize="small" class="section-gap">
            <div nz-card-extra>
              <span class="muted">{{ diagnoseModel || 'AI' }}</span>
              @if (diagnoseLoading) {
                <button nz-button nzSize="small" nzDanger type="button" (click)="stopDiagnose()">{{ 'ai.diagnoseStop' | t }}</button>
              }
            </div>
            @if (diagnoseError) {
              <nz-alert nzType="warning" [nzMessage]="diagnoseError" nzShowIcon></nz-alert>
            }
            @if (diagnoseHtml) {
              <div class="ai-md diagnose-body" [innerHTML]="diagnoseHtml"></div>
            } @else if (diagnoseLoading) {
              <p class="muted">{{ 'home.diagnoseCollecting' | t }}</p>
            } @else {
              <p class="muted">{{ 'home.diagnoseHint' | t }}</p>
            }
            <div style="margin-top: 12px">
              <button nz-button nzType="primary" type="button" [nzLoading]="diagnoseLoading" (click)="runDiagnose()">{{ 'home.startDiagnose' | t }}</button>
            </div>
          </nz-card>
        }

        @if (error) {
          <nz-alert nzType="warning" [nzMessage]="error" nzShowIcon style="margin-bottom: 16px"></nz-alert>
        }

        @if (layoutTip) {
          <nz-alert nzType="info" [nzMessage]="layoutTip" nzShowIcon style="margin-bottom: 16px"></nz-alert>
        }

        @if (layoutEditing && hiddenWidgets.length) {
          <div style="margin-bottom: 16px">
            <p class="banner-sub">{{ 'home.hiddenCards' | t }}</p>
            <div style="display: flex; flex-wrap: wrap; gap: 8px">
              @for (widget of hiddenWidgets; track widget.name) {
                <button nz-button nzSize="small" (click)="restoreWidget(widget.name)">{{ 'home.clickRestore' | t: widget.title }}</button>
              }
            </div>
          </div>
        }

        @if (view?.kpis?.length) {
          <div nz-row [nzGutter]="[16, 16]" style="margin-bottom: 16px">
            @for (kpi of view!.kpis; track kpi.name) {
              <div nz-col [nzXs]="24" [nzSm]="12" [nzMd]="6">
                <nz-card class="kpi" [nzHoverable]="!!kpi.url" (click)="openKpi(kpi.url)">
                  <nz-statistic [nzTitle]="kpi.label" [nzValue]="kpi.value || '-'"></nz-statistic>
                  @if (kpi.trend) {
                    <p class="kpi-trend">{{ kpi.trend }}</p>
                  }
                </nz-card>
              </div>
            }
          </div>
        }

        @if (visibleWidgets.length) {
          <div nz-row [nzGutter]="[16, 16]">
            @for (widget of visibleWidgets; track widget.name) {
              <div
                nz-col
                [nzXs]="24"
                [nzMd]="widget.cols * 2"
                [attr.draggable]="layoutEditing"
                (dragstart)="onDragStart(widget.name)"
                (dragover)="$event.preventDefault()"
                (drop)="onDropOn(widget.name)"
              >
                <nz-card [attr.data-widget]="widget.name">
                  <div class="widget-header">
                    <span>{{ widget.title }}</span>
                    @if (layoutEditing) {
                      <button nz-button nzType="text" nzSize="small" (click)="hideWidget(widget.name)">{{ 'home.hide' | t }}</button>
                    }
                  </div>
                  <ng-container *ngTemplateOutlet="widgetBody; context: { $implicit: widget }"></ng-container>
                </nz-card>
              </div>
            }
          </div>
        }

        @if (view && !view.hasContent) {
          <nz-empty [nzNotFoundContent]="'home.noWidgetData' | t"></nz-empty>
        }
      }
    </nz-spin>

    <ng-template #widgetBody let-widget>
      @if (widget.kind === 'monitor') {
        @if (monitorPoints.length > 1) {
          <div #monitorChart class="monitor-chart"></div>
        } @else {
          <div class="monitor-placeholder">{{ 'home.chartLoading' | t }}</div>
        }
        <div class="monitor-legend">
          <span>CPU {{ latestMonitor?.cpu ?? 0 }}%</span>
          <span>{{ 'home.memory' | t: latestMonitor?.memory ?? 0 }}</span>
          @if (latestMonitor?.memUsed != null && latestMonitor?.memTotal) {
            <span>{{ latestMonitor!.memUsed }} / {{ latestMonitor!.memTotal }} MB</span>
          }
        </div>
      } @else if (widget.kind === 'profile' && widget.profile) {
        <div class="profile-head">
          <div class="profile-avatar">{{ widget.profile.initial }}</div>
          <div>
            <div class="profile-name">{{ widget.profile.displayName }}</div>
            <div class="profile-tags">
              <nz-tag [nzColor]="widget.profile.online ? 'success' : 'default'">
                {{ widget.profile.online ? ('common.online' | t) : ('common.offline' | t) }}
              </nz-tag>
              @for (role of widget.profile.roles; track role) {
                <nz-tag>{{ role }}</nz-tag>
              }
            </div>
          </div>
        </div>
        <nz-descriptions nzSize="small" [nzColumn]="1" nzBordered>
          @for (row of widget.profile.rows; track row.key; let i = $index) {
            <nz-descriptions-item [nzTitle]="profileLabels[i] || row.key">{{ row.text }}</nz-descriptions-item>
          }
        </nz-descriptions>
      } @else if (widget.kind === 'quickLinks') {
        @if (widget.links?.length) {
          <div class="links">
            @for (link of widget.links; track link.url) {
              <button nz-button (click)="navigate(link.url)">
                <span nz-icon [nzType]="quickIcon(link.url)"></span>
                {{ link.name }}
              </button>
            }
          </div>
        } @else {
          <nz-empty [nzNotFoundContent]="'home.noQuickLinks' | t"></nz-empty>
        }
      } @else if (widget.kind === 'loginLog') {
        <div nz-row [nzGutter]="16">
          <div nz-col [nzXs]="24" [nzSm]="24">
            <div class="list-title">{{ 'home.recentLogin' | t }}</div>
            @if (widget.logins?.length) {
              <ul class="plain-list">
                @for (item of widget.logins; track $index) {
                  <li>
                    <span>{{ item.title }}</span>
                    <span class="muted">{{ item.subtitle }} · {{ item.time }}</span>
                  </li>
                }
              </ul>
            } @else {
              <nz-empty [nzNotFoundContent]="'home.noLoginRecords' | t"></nz-empty>
            }
          </div>
          <div nz-col [nzXs]="24" [nzSm]="24">
            <div class="list-title">{{ 'home.onlineUsers' | t }}</div>
            @if (widget.onlines?.length) {
              <ul class="plain-list">
                @for (item of widget.onlines; track $index) {
                  <li>
                    <span>{{ item.title }}</span>
                    <span class="muted">{{ item.subtitle }} · {{ item.time }}</span>
                  </li>
                }
              </ul>
            } @else {
              <nz-empty [nzNotFoundContent]="'home.noOnlineUsers' | t"></nz-empty>
            }
          </div>
        </div>
      } @else if (widget.kind === 'kv' && widget.rows?.length) {
        <nz-descriptions nzSize="small" [nzColumn]="1" nzBordered>
          @for (row of widget.rows; track row.key) {
            <nz-descriptions-item [nzTitle]="row.key">
              @if (row.link) {
                <a [href]="row.link.href" [attr.target]="row.link.external ? '_blank' : null" rel="noopener noreferrer">
                  {{ row.link.text }}
                </a>
              } @else {
                {{ row.text }}
              }
            </nz-descriptions-item>
          }
        </nz-descriptions>
      } @else if (widget.kind === 'text') {
        <p>{{ widget.text }}</p>
      } @else {
        <nz-empty [nzNotFoundContent]="'common.empty' | t"></nz-empty>
      }
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [
    `
      .banner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
        margin-bottom: var(--sp-4);
        padding: 20px 24px;
        border-radius: var(--radius-lg);
        background: linear-gradient(120deg, var(--brand) 0%, #4096ff 46%, #36cfc9 100%);
        color: #fff;
        box-shadow: var(--shadow-pop);
      }
      .banner h2 {
        margin: 0 0 4px;
        font-size: 22px;
        font-weight: 600;
      }
      .banner-sub {
        margin: 0;
        color: rgba(255, 255, 255, 0.82);
        font-size: 13px;
      }
      .banner .ant-btn {
        background: rgba(255, 255, 255, 0.16);
        border-color: rgba(255, 255, 255, 0.34);
        color: #fff;
      }
      .banner .ant-btn:hover {
        background: rgba(255, 255, 255, 0.26);
        border-color: #fff;
        color: #fff;
      }
      .layout-actions .ant-btn-text {
        color: #fff;
      }
      .kpi {
        height: 100%;
      }
      .kpi :is(.ant-statistic-title) {
        color: var(--text-3);
        font-size: var(--fs-caption);
      }
      .kpi :is(.ant-statistic-content) {
        font-size: 28px;
        font-weight: 600;
        line-height: 1.2;
        letter-spacing: -0.01em;
        font-variant-numeric: tabular-nums;
      }
      .layout-actions { display: flex; gap: 8px; }
    .widget-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .kpi-trend {
        margin: 4px 0 0;
        color: var(--cube-text-secondary);
        font-size: 12px;
      }
      .monitor-chart {
        width: 100%;
        height: 120px;
      }
      .monitor-placeholder {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 120px;
        color: var(--text-4);
        font-size: var(--fs-caption);
        background: repeating-linear-gradient(0deg, transparent, transparent 27px, var(--split) 28px);
      }
      .diagnose-body {
        max-height: 420px;
        overflow-y: auto;
        padding: var(--sp-2);
        background: var(--bg-fill-2);
        border-radius: var(--radius);
      }
      .monitor-legend {
        display: flex;
        gap: 16px;
        font-size: 12px;
        color: var(--cube-text-secondary);
      }
      .profile-head {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-bottom: 12px;
      }
      .profile-avatar {
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: #1677ff;
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 600;
      }
      .profile-name {
        font-weight: 600;      }
      .profile-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 4px;
      }
      .links {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: var(--sp-2);
      }
      .links .ant-btn {
        height: 64px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        white-space: normal;
        line-height: 1.3;
        font-size: var(--fs-caption);
      }
      .links .ant-btn span[nz-icon] {
        font-size: 16px;
      }
      .list-title {
        margin-bottom: 4px;
        font-size: 12px;
        color: var(--cube-text-secondary);
      }
      .plain-list {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .plain-list li {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 4px 0;
        font-size: 13px;
        border-bottom: 1px dashed var(--cube-border);
      }
      .plain-list li > span {
        min-width: 0;
      }
      .plain-list li > span:first-child {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .plain-list li > span:last-child {
        flex: 0 1 auto;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        text-align: right;
      }
      .muted {
        color: var(--cube-text-secondary);
      }
    `,
  ],
})
export class HomeComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('monitorChart') monitorChart?: ElementRef<HTMLDivElement>;

  view: WorkbenchView | null = null;
  loading = false;
  error = '';
  monitorPoints: MonitorPoint[] = [];
  chart = buildMonitorChart([], 320, 120);
  latestMonitor: MonitorPoint | null = null;
  get profileLabels(): string[] {
    return PROFILE_LABEL_KEYS.map((key) => this.i18n.t(key));
  }
  diagnoseVisible = false;
  diagnoseLoading = false;
  diagnoseError = '';
  diagnoseModel = '';
  diagnoseText = '';
  diagnoseHtml: SafeHtml | null = null;
  private monitorInstance: echarts.ECharts | null = null;
  private monitorResize = () => this.monitorInstance?.resize();
  today = new Date().toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });
  greeting = '';

  // --- 卡片布局：拖动排序 / 隐藏 / 持久化 ---
  layout: WidgetLayoutMap = {};
  visibleWidgets: WorkbenchWidgetView[] = [];
  hiddenWidgets: WorkbenchWidgetView[] = [];
  layoutEditing = false;
  savingLayout = false;
  layoutTip = '';
  private draggingName = '';

  private loader;
  private layoutLoader;
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;

  constructor(
    private apiService: ApiService,
    private router: Router,
    private ai: AiService,
    private userService: UserService,
    private sanitizer: DomSanitizer,
    private i18n: I18nService,
  ) {
    this.loader = createWorkbenchLoader(this.apiService.api);
    this.layoutLoader = createWidgetLayoutLoader(this.apiService.api);
    this.greeting = this.resolveGreeting();
  }

  get canDiagnose(): boolean {
    return this.userService.user()?.isSystemAdmin === true;
  }

  ngOnInit(): void {
    this.ai.setPageContext({ page: 'list', mode: 'add', id: 0, query: {} });
    void this.load();
    window.addEventListener('resize', this.monitorResize);
  }

  ngOnDestroy(): void {
    this.stopPolling();
    this.ai.abortDiagnose();
    this.monitorInstance?.dispose();
    this.monitorInstance = null;
    window.removeEventListener('resize', this.monitorResize);
  }

  ngAfterViewChecked(): void {
    if (this.monitorChart && !this.monitorInstance && this.monitorPoints.length) this.initMonitorChart();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const result = await this.loader.load();
      if (result.data) {
        this.view = buildWorkbenchView(result.data as WorkbenchData);
        if (!this.layoutEditing) {
          this.layout = await this.layoutLoader.load();
          this.applyLayout(this.view.widgets);
        }
        this.syncPolling();
      } else {
        this.error = result.error || this.i18n.t('home.loadFailed');
      }
    } catch (ex) {
      this.error = ex instanceof Error ? ex.message : String(ex);
    } finally {
      this.loading = false;
    }
  }

  async reload(): Promise<void> {
    await this.load();
  }

  applyLayout(widgets: WorkbenchWidgetView[]): void {
    const merged = mergeWidgetsWithLayout(widgets, this.layout);
    this.visibleWidgets = merged.visible;
    this.hiddenWidgets = merged.hidden;
  }

  startLayoutEdit(): void {
    this.layoutEditing = true;
    this.layoutTip = this.i18n.t('home.layoutTipDrag');
  }

  cancelLayoutEdit(): void {
    this.layoutEditing = false;
    this.layoutTip = '';
    if (this.view) this.applyLayout(this.view.widgets);
  }

  onDragStart(name: string): void {
    this.draggingName = name;
  }

  onDropOn(target: string): void {
    if (!this.layoutEditing || !this.draggingName) return;
    this.visibleWidgets = moveWidget(this.visibleWidgets, this.draggingName, target);
    this.draggingName = '';
  }

  hideWidget(name: string): void {
    const index = this.visibleWidgets.findIndex((item) => item.name === name);
    if (index < 0) return;
    const [widget] = this.visibleWidgets.splice(index, 1);
    this.visibleWidgets = [...this.visibleWidgets];
    this.hiddenWidgets = [...this.hiddenWidgets, widget];
  }

  restoreWidget(name: string): void {
    const index = this.hiddenWidgets.findIndex((item) => item.name === name);
    if (index < 0) return;
    const [widget] = this.hiddenWidgets.splice(index, 1);
    this.hiddenWidgets = [...this.hiddenWidgets];
    this.visibleWidgets = [...this.visibleWidgets, widget];
  }

  async saveLayoutChanges(): Promise<void> {
    this.savingLayout = true;
    try {
      const map = buildWidgetLayout(this.visibleWidgets, this.hiddenWidgets);
      if (await this.layoutLoader.save(map)) {
        this.layout = map;
        this.layoutTip = this.i18n.t('home.layoutSaved');
      } else {
        this.layoutTip = this.i18n.t('home.layoutSaveFailed');
      }
    } finally {
      this.savingLayout = false;
    }
  }

  async resetLayoutChanges(): Promise<void> {
    this.savingLayout = true;
    try {
      if (await this.layoutLoader.reset()) {
        this.layout = {};
        this.layoutTip = this.i18n.t('home.layoutReset');
        if (this.view) this.applyLayout(this.view.widgets);
      } else {
        this.layoutTip = this.i18n.t('home.layoutResetFailed');
      }
    } finally {
      this.savingLayout = false;
    }
  }

  openKpi(url?: string): void {
    if (url) void this.router.navigateByUrl(url);
  }

  navigate(url: string): void {
    if (url) void this.router.navigateByUrl(url);
  }

  /** 快捷入口图标：按目标路径猜语义图标，未知路径回退外链图标 */
  quickIcon(url?: string): string {
    const text = (url ?? '').toLowerCase();
    if (text.includes('user')) return 'user';
    if (text.includes('role') || text.includes('permission')) return 'safety-certificate';
    if (text.includes('notify') || text.includes('message')) return 'notification';
    if (text.includes('file') || text.includes('upload')) return 'folder-open';
    if (text.includes('lov') || text.includes('tag')) return 'tag';
    if (text.includes('menu')) return 'menu';
    if (text.includes('audit') || text.includes('log')) return 'audit';
    if (text.includes('depart') || text.includes('dept') || text.includes('organ')) return 'team';
    if (text.includes('setting') || text.includes('config')) return 'setting';
    if (text.includes('database') || text.includes('db') || text.includes('xcode')) return 'database';
    return 'link';
  }

  private syncPolling(): void {
    if (this.view?.hasChartWidget) this.startPolling();
    else this.stopPolling();
  }

  private startPolling(): void {
    if (this.timer) return;
    void this.pollMonitor();
    this.timer = setInterval(() => void this.pollMonitor(), MONITOR_POLL_INTERVAL);
  }

  private stopPolling(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  private async pollMonitor(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    try {
      this.monitorPoints = appendMonitorPoint(this.monitorPoints, await this.loader.pollMonitor());
      this.chart = buildMonitorChart(this.monitorPoints, 320, 120);
      this.latestMonitor = this.monitorPoints[this.monitorPoints.length - 1] ?? null;
      this.monitorInstance?.setOption(this.monitorOption());
    } catch {
      // 监控曲线属于增强信息，单次失败不打断工作台主流程
    } finally {
      this.polling = false;
    }
  }

  /** ECharts 监控曲线：CPU/内存双折线，切主题与容器尺寸自适应 */
  private initMonitorChart() {
    if (!this.monitorChart) return;
    this.monitorInstance?.dispose();
    this.monitorInstance = echarts.init(this.monitorChart.nativeElement);
    this.monitorInstance.setOption(this.monitorOption());
  }

  private monitorOption(): echarts.EChartsOption {
    const points = this.monitorPoints;
    // 只有一个采样点时折线画不出来（symbol: none），改画圆点，避免卡片看起来空白
    const single = points.length <= 1;
    return {
      grid: { left: 8, right: 8, top: 16, bottom: 4, containLabel: true },
      tooltip: { trigger: 'axis' },
      xAxis: { type: 'category', data: points.map((item) => item.label), boundaryGap: false, show: false },
      yAxis: { type: 'value', min: 0, max: 100, show: false },
      series: [
        {
          name: 'CPU',
          type: 'line',
          smooth: true,
          symbol: single ? 'circle' : 'none',
          symbolSize: 6,
          data: points.map((item) => item.cpu),
          areaStyle: { opacity: 0.08 },
          lineStyle: { width: 2 },
          color: '#1677ff',
        },
        {
          name: this.i18n.t('common.memory'),
          type: 'line',
          smooth: true,
          symbol: single ? 'circle' : 'none',
          symbolSize: 6,
          data: points.map((item) => item.memory),
          lineStyle: { width: 2 },
          color: '#52c41a',
        },
      ],
    };
  }

  toggleDiagnose() {
    if (this.diagnoseVisible) {
      this.diagnoseVisible = false;
      this.ai.abortDiagnose();
      this.diagnoseLoading = false;
      return;
    }
    this.runDiagnose();
  }

  runDiagnose() {
    this.diagnoseVisible = true;
    this.diagnoseLoading = true;
    this.diagnoseError = '';
    this.diagnoseText = '';
    this.diagnoseHtml = null;
    this.diagnoseModel = '';
    void this.ai.diagnose({
      onMeta: (meta) => {
        if (meta.model) this.diagnoseModel = meta.model;
      },
      onText: (chunk) => {
        this.diagnoseText += chunk;
        this.diagnoseHtml = this.toMarkdownHtml(this.diagnoseText);
      },
      onDone: () => {
        this.diagnoseLoading = false;
        this.diagnoseHtml = this.toMarkdownHtml(this.diagnoseText);
      },
      onError: (message) => {
        this.diagnoseLoading = false;
        this.diagnoseError = message;
      },
    });
  }

  stopDiagnose() {
    this.ai.abortDiagnose();
    this.diagnoseLoading = false;
  }

  private toMarkdownHtml(text: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(sanitizeHtml(renderMarkdown(text)));
  }


  private resolveGreeting(): string {
    const hour = new Date().getHours();
    if (hour < 6) return this.i18n.t('home.greetingNight');
    if (hour < 12) return this.i18n.t('home.greetingMorning');
    if (hour < 14) return this.i18n.t('home.greetingNoon');
    if (hour < 18) return this.i18n.t('home.greetingAfternoon');
    return this.i18n.t('home.greetingEvening');
  }
}

