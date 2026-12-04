# Angular 皮肤设计说明

> 版本：v1.0 | 日期：2026-12-04 | 状态：设计稿已交付，待按屏评审后落地
>
> 配套设计稿：[Angular-设计稿.html](Angular-设计稿.html)（单文件，双击或本地静态服务器打开）
>
> 依据：《皮肤功能清单》（NewLife.Cube 仓库 `Doc/UI设计/皮肤功能清单.md`）、《皮肤设计规范》、本仓库[需求文档](../../../需求文档.md)、[功能清单](../../../功能清单.md)、[架构设计](../../../架构设计.md)


> **版本更新（2026-12-04）**：仓库已升级 Angular 19.2 → **22.3.2**、@angular/cli/build → **22.3.0**、ng-zorro-antd 19.3 → **22.2.1**、@ant-design/icons-angular → **22.1.1**、TypeScript 5.7 → **6.0.3**、zone.js **0.16.3**、echarts **6.1.0**；设计稿 CDN 已同步为 ng-zorro-antd 22.2.1（含暗色样式）。
> - 迁移要点：control-flow 语法、ChangeDetectionStrategy.Eager、provideZoneChangeDetection()、NzDropdownModule/NzTooltipModule 改名、
z-tabs 替代 
z-tabset、NzMessageModule 移除、
zAutosize → CDK cdkTextareaAutosize。
> - 验证：
g build 通过，单测 70/70 通过，登录页运行时冒烟通过；登录后的列表/表单页需连后端回归。

## 1. 概述与定位

本设计稿定义 NewLife 魔方第三代 SPA 皮肤 **Angular 19 + NG-ZORRO 19** 的九屏视觉与交互规格，按《皮肤功能清单》A-01～J-05 逐项落到页面、字段、状态与端点。设计目标是"先补齐缺口，再统一视觉"：现有皮肤已具备登录、列表、表单、工作台、个人中心与错误页，但账号流程与系统管理仍有明确断点，本稿优先修复。

### 1.1 现有缺口（优先解决）

| 缺口 | 现状证据 | 后果 | 本稿处理 |
| --- | --- | --- | --- |
| A-04 激活页缺失 | `app.routes.ts` 只有 `login` / `register` / `forgot-password`，布局内 `**` 会吞掉 `/activate` | 邮件/短信激活链接无处落地，账号无法激活 | 新增顶层 `/activate`：链接激活成功态、验证码激活、重发、过期错误 |
| A-06 OAuth 回跳注册缺失 | 登录页仅渲染 `LoginConfig.oauth[]` 并跳 `/Sso/Login/{provider}`，无 `OAuthPendingInfo` 页面 | 第三方首次登录无法完成注册绑定 | 新增顶层 `/oauth/register?token=`：预填、已验证标识、`category=oauth` 提交 |
| A-05 MFA 入口不可达 | 登录组件有 MFA 弹窗，但 `security.mfaAvailable` 未用于提示，安全中心与登录页无独立入口 | 开启 MFA 后用户不知道下一步；刷新丢失 `mfaToken` | 登录页显式 MFA 流程卡 + 安全中心 MFA 管理；令牌存 `sessionStorage` 可恢复 |
| F 通知缺失 | `src/app` 无通知页面、无 `/Notify/*` 调用 | 铃铛、消息中心、偏好、SSE 都不可用 | 新增 `/notify` 三栏消息中心 + 铃铛 + 偏好 + SSE 状态 + 推送设备 |
| H 系统管理特殊页缺失 | 仅有 `/meta` 驱动的通用列表/表单，无权限树、角色分配、设置中心、文件管理 | 管理员无法在 SPA 内完成授权与运维 | 新增 `/admin/*` 四组页面 + 无 `/meta` 降级说明 |
| C-04 列设置为气泡 | `column-setting.component.ts` 用 `nz-popover` | 字段多时空间不足、排序体验差 | 改为右侧抽屉：勾选、拖动排序、固定列、恢复默认 |
| E-01 监控图为手绘 SVG | `home.component.ts` 用 `<polyline>` 拼 CPU/内存 | 无缩放、无 tooltip、无自适应 | 统一 ECharts 6.1；折线/面积/柱线三型，切换主题重建 |
| H-07 无 `/meta` 白屏 | `DynamicPage` 依赖 `/meta`，接口型控制器可能空页 | 用户看到空白或 404 | 统一说明卡：展示请求路径、原因、返回与替代入口 |

### 1.2 设计稿是什么 / 不是什么

- **是**：静态可交互规格。九屏可直接切换，明暗/宽度可切换，真实 NG-ZORRO 类名与结构，真实中文业务数据，HTML 注释标注功能编号和现有端点。
- **不是**：可运行 Angular 应用。设计稿不引入 Angular 运行时、不发请求、不写后端；落地时按 §5 映射到 `nz-*` 组件与 `@newlifex/cube` 逻辑。

### 1.3 取舍记录

| 取舍 | 决定 | 理由 |
| --- | --- | --- |
| 屏幕数量 | 固定九屏，MFA/激活/OAuth 回跳放在"登录与账号"屏内 | 与《设计稿 README》九屏基线一致；账号流程同源，评审时一屏看全 |
| 登录标签冒号 | 登录卡去掉冒号（`ant-form-item-no-colon`），业务表单保留 Ant 默认冒号 | 对齐现有 `login.component.ts` 的 `nzNoColon`；业务表单保持 Ant 语义 |
| 工具栏下拉 | 不常驻展开，另设"工具栏下拉"演示卡 | 常驻下拉会遮挡批量条与表头，评审时误判层级 |
| 宽度示意 | `html[data-width]` + 容器查询模拟 1440/2560/390 | 单文件内真实演示响应式，不依赖窗口宽度 |
| 图表库版本 | 设计稿用 ECharts 6.1.0，仓库当前 5.6.0 | 设计要求最新稳定版；落地前按 §6 升级并回归 |
| 端点 | 只写共享包已有或《皮肤功能清单》点名的端点 | 不发明接口；未封装的标注"按 /Notify/*、/api/Admin/File/* 现有端点" |

## 2. 技术栈与版本

### 2.1 版本对照

| 项 | 仓库当前（`web/package.json`） | 设计稿采用 | npm 最新（2026-12-04 查询） | 建议 |
| --- | --- | --- | --- | --- |
| Angular | `^19.2.0` | 静态标记，版本无关 | `22.3.2` | 分三阶段升级到 22.x，见 §2.2 |
| NG-ZORRO | `^19.1.0` | `19.1.0` 固定 CDN | `22.2.1` | 与 Angular 主版本严格同步升级 |
| @ant-design/icons-angular | `^19.0.0` | 用 FontAwesome 6.7.2 兼容展示 | `22.1.1` | 保留现有图标体系；随 Angular 22 升级时同步到 22.x |
| @newlifex/cube | `0.2.0`（精确版本） | `0.2.0`（设计说明标注） | 以 npm 正式版为准 | 升级前先跑共享包单测与类型检查 |
| ECharts | `^5.6.0` | `6.1.0` 固定 CDN | `6.1.0` | 升级到 6.1 并按需引入，见 §6 |
| TypeScript | `~5.7.0` | — | 以 `ng update` 推荐为准 | 随 Angular 主版本升级，不单独跳版 |
| RxJS | `~7.8.0` | — | 7.8.x | 保持 |
| zone.js | `~0.15.0` | — | — | 暂不切 zoneless，见 §6 |
| 构建器 | `@angular/build ^19.2.0` | — | 随主版本 | 继续使用 application builder |

> 版本事实以 `npm view` 查询结果为准；TypeScript 与 Node 的具体下限以 Angular 官方兼容表/`ng update` 输出为准，本文不臆测。

### 2.2 升级路径（19 → 22）

1. **一次只升一个大版本**：`ng update @angular/core@20 @angular/cli@20` → 21 → 22；每步同步 `ng-zorro-antd` 到同主版本。
2. **每步执行**：`pnpm typecheck`（`ng build` 已含类型检查）、`pnpm test:unit`、`pnpm build`、`dotnet build`（wwwroot 重新嵌入）。
3. **重点检查**：standalone 组件导入、`*nzSpaceItem` 结构指令、`NzModal` 的 `nzOnOk` 行为、`nz-table` 模板、`nz-menu` 主题类名、`ng-zorro-antd.dark.min.css` 路径。
4. **Node 版本**：Angular 20+ 对 Node 下限提高（20.19+ / 22.12+ 一档），升级前先对齐 CI 的 `setup-node`。
5. **共享包**：`@newlifex/cube` 是框架无关的 TS 包，先确认其 `peerDependencies` 与 TS 版本，再升级 Angular；必要时先发共享包补丁版。
6. **不建议一次跨三个大版本**：路由、表单、动画与样式类名都可能同时变化，排障成本高于分三步。

## 3. 设计令牌

设计稿令牌集中在 HTML `:root`，逐项注释；落地时复制到 `web/src/styles.css`，组件样式只引用变量。暗色通过 `html[data-theme="dark"]` 覆盖，并启用 `ng-zorro-antd.dark.min.css`。

### 3.1 颜色

| 令牌 | 浅色 | 暗色 | 用途 |
| --- | --- | --- | --- |
| `--brand` | `#1677ff` | 同左 | 主按钮、链接、选中态、焦点环 |
| `--brand-hover` | `#4096ff` | 同左 | 主按钮悬浮 |
| `--brand-active` | `#0958d9` | 同左 | 主按钮按下 |
| `--brand-bg` | `#e6f4ff` | `#111a2c` | 选中行、标签、提示底色 |
| `--success` / `--success-bg` | `#52c41a` / `#f6ffed` | 同色 / `#162312` | 成功、启用、在线 |
| `--warning` / `--warning-bg` | `#faad14` / `#fffbe6` | 同色 / `#2b2111` | 待激活、告警、限流 |
| `--danger` / `--danger-bg` | `#ff4d4f` / `#fff2f0` | 同色 / `#2a1215` | 删除、错误、危险区 |
| `--info` / `--info-bg` | `#1677ff` / `#e6f4ff` | 同色 / `#111a2c` | 说明提示 |
| `--bg-page` | `#f5f5f5` | `#000000` | 页面背景 |
| `--bg-card` | `#ffffff` | `#141414` | 卡片/表格/表单 |
| `--bg-elevated` | `#ffffff` | `#1f1f1f` | 弹窗、抽屉、下拉 |
| `--bg-sider` | `#001529` | 同左 | 深色侧栏 |
| `--bg-header` | `#ffffff` | `#141414` | 顶栏 |
| `--bg-fill` / `--bg-fill-2` | `#f5f5f5` / `#fafafa` | `#1f1f1f` / `#1d1d1d` | 填充、次背景 |
| `--table-head` | `#fafafa` | `#1d1d1d` | 表头 |
| `--border` / `--border-strong` | `#f0f0f0` / `#d9d9d9` | `#303030` / `#424242` | 分割线 / 控件描边 |
| `--text-1` | `rgba(0,0,0,.88)` | `rgba(255,255,255,.85)` | 主文 |
| `--text-2` | `rgba(0,0,0,.65)` | `rgba(255,255,255,.65)` | 次文 |
| `--text-3` | `rgba(0,0,0,.45)` | `rgba(255,255,255,.45)` | 辅助说明 |
| `--text-4` | `rgba(0,0,0,.25)` | `rgba(255,255,255,.25)` | 占位、禁用 |

> 语义色只表达语义。品牌色不用于"装饰性渐变块"；工作台横幅是唯一的品牌渐变例外。

### 3.2 字体、间距、圆角、尺寸

| 类别 | 令牌 | 值 | 用途 |
| --- | --- | --- | --- |
| 字体 | `--font-sans` | `"PingFang SC", "Microsoft YaHei", system-ui, ...` | 全部界面 |
| 等宽 | `--font-mono` | `ui-monospace, ... Consolas` | 主键、JSON、URL、请求编号 |
| 字号 | `--fs-page-title` | `20px` | 页面标题 |
| 字号 | `--fs-card-title` | `16px` | 卡片/区块标题 |
| 字号 | `--fs-body` | `14px` | 正文、表格、表单 |
| 字号 | `--fs-caption` | `12px` | 辅助说明、标签 |
| 间距 | `--sp-1`～`--sp-6` | `4/8/12/16/24/32px` | 全站栅格与内边距 |
| 圆角 | `--radius-sm` | `2px` | 标签、徽标、小方块 |
| 圆角 | `--radius` | `6px` | 按钮、输入框、下拉 |
| 圆角 | `--radius-lg` | `6px` | 卡片、弹窗、抽屉（上限 6px） |
| 阴影 | `--shadow-card` | `none` | 卡片优先用边框分层 |
| 阴影 | `--shadow-pop` | 双层柔和阴影 | 弹窗、抽屉、下拉 |
| 尺寸 | `--header-h` | `64px` | 顶栏（与现有 layout 对齐） |
| 尺寸 | `--sider-w` / `--sider-collapsed` | `220px` / `48px` | 侧栏展开/折叠 |
| 尺寸 | `--control-h` / `--control-h-sm` | `32px` / `24px` | 输入、按钮、选择器 |

### 3.3 组件约定

| 组件 | 规范 |
| --- | --- |
| 按钮 | 主按钮实心品牌色；次按钮描边；危险按钮仅用于不可逆操作；图标按钮 32×32 且必须有 `aria-label` |
| 卡片 | 白底 + `1px` `--border` + `6px` 圆角；标题 16px/600；卡片头 48px |
| 表格 | 表头 `--table-head`，行高 40px（紧凑 36px），数值右对齐，时间列 140px，主键列 80px |
| 表单 | 控件 32px；标签与控件间距 4px；必填红星；错误红字在字段下方；字段说明 12px |
| 弹窗 | 宽 440/520px；危险确认用 `role="alertdialog"`；按钮顺序"取消 → 危险操作" |
| 抽屉 | 右侧 380px；列设置/筛选详情使用；移动端 92% 宽 |
| 状态 | 加载骨架、空态、错误重试三件套；所有列表/卡片都要有 |

## 4. 九屏说明

| 屏 | 锚点 | 覆盖功能 | 关键内容 |
| --- | --- | --- | --- |
| 登录与账号 | `#screen-login` | A-01～A-08、J-01 | 密码/短信/邮箱登录、验证码、租户、错误与限流；注册、找回、激活、OAuth 回跳、SSO、MFA 六张流程卡 |
| 壳层与导航 | `#screen-shell` | B-01～B-10、I-01 | 深色侧栏 220/48、顶栏、面包屑、5 个标签、菜单搜索、用户/租户/语言/主题菜单、移动抽屉、AI 助手 |
| 列表页 | `#screen-list` | C-01～C-12、J-02、J-04 | 10 类查询控件、28 列表格、18 行 ItemType 矩阵、批量条、统计行、分页、图表、三态、树表、只读页、列设置抽屉、导入与删除确认 |
| 表单与详情 | `#screen-form` | D-01～D-06、J-02 | 6 个分组、全部 29 类控件、fieldErrors 汇总、未保存确认、详情、单对象配置页 |
| 工作台 | `#screen-workbench` | E-01～E-03、I-01 | 问候横幅、4 KPI、访问趋势、监控、系统信息、快捷入口、个人信息、登录/在线、布局编辑、AI 诊断、AI 助手 |
| 通知 | `#screen-notify` | F-01～F-04 | SSE 状态、三栏消息中心、分类/未读、详情、偏好矩阵、推送设备、空/加载态 |
| 个人中心与安全 | `#screen-account` | G-01～G-03 | 封面/头像/统计、资料表单、改密、换绑、第三方绑定、MFA 管理、注销危险区与两个确认弹窗 |
| 系统管理 | `#screen-admin` | H-01～H-07 | 权限树（6 权限位）、角色分配（主角色+角色组）、设置中心、文件管理、无 meta 降级、维护工具、删除确认 |
| 状态页 | `#screen-status` | B-08、J-02、J-03 | 403 全屏、404/500/429/离线/维护/成功、401 过期弹窗、按钮权限、加载/空态 |

### 4.1 登录与账号（缺口优先）

- 能力开关：`login.password/sms/mail/captcha`、`register.*`、`security.mfaAvailable`、`oauth[]`、`enableTenant`；未启用的 Tab/按钮不渲染。
- 错误态：`code=-3` 账号密码错误、剩余尝试次数、限流倒计时；图形验证码 `GET /Auth/Captcha`，点击刷新。
- 激活：链接直达自动提交（成功/过期两态），验证码激活 + 重发；路由 `/activate?token=&account=`。
- OAuth 回跳：`GET /Auth/OAuthPendingInfo?token=` 预填用户名/邮箱，`POST /Auth/Register` 带 `category=oauth` 与 `oauthToken`；注册成功清理 URL。
- MFA：6 位分组输入、备用码入口、错误剩余次数、`mfaToken` 存 `sessionStorage`；安全中心复用 `/Mfa/*`。
- SSO：跳转中、未配置、失败三态；回跳已绑定直接登录，未绑定进入 OAuth 回跳注册。

### 4.2 列表页覆盖口径

- **查询控件（10 类）**：关键字模糊、布尔单选、枚举单选、枚举多选、数据源单选、数据源多选、日期区间、数值区间、地区级联、LOV。
- **ItemType（18 组）**：主键/只读、布尔、枚举单选/多选、Map、LOV、树形、字符串/大文本、密码、IP、日期/时间、时长、数值/金额/百分比/GMK、图片/文件、HTML/Markdown/Json、颜色/图标、地区、超链接/虚拟列。
- **表格能力**：列宽/对齐、横向滚动、固定列、行选择、批量条、统计行、分页、刷新、图表切换、列设置抽屉、导入导出、删除全部（开发模式）、树表、只读页。
- **权限**：新增 0x02、修改 0x04、删除 0x08、审批 0x10、导出 0x20；无权限按钮不渲染，解释性场景才禁用。

### 4.3 表单与详情覆盖口径

- 控件：文本、密码、邮箱、手机、网址、大文本、数字、金额、百分比、开关、复选框、单选、多选、Map 单选/多选、LOV/LOV 多选、地区、日期、日期时间、时间、时长、颜色、图标、图片、文件、富文本、Markdown、Json、只读。
- 校验：必填、长度、格式（邮箱/手机/网址）、JSON 解析、条件必填；右侧汇总 + 字段下方红字。
- 未保存：切换标签/返回/离开页面弹确认，三动作"取消/继续编辑/放弃修改"。
- 详情：只读描述列表、Markdown 渲染、审计四要素、编辑/删除按钮按权限。
- 单对象配置：`GET /Cube/GetPageConfig` / `PUT /Cube/SetPageConfig`；设置中心复用同一渲染。

## 5. 落地映射

### 5.1 路由

| 路由 | 组件（相对 `web/src/app`） | 状态 | 功能 |
| --- | --- | --- | --- |
| `/login` | `pages/login/login.component.ts` | 已有 | A-01、A-05；新增 OAuth token 检测与跳转 |
| `/activate` | `pages/activate/activate.component.ts` | **新增** | A-04 |
| `/oauth/register` | `pages/oauth-register/oauth-register.component.ts` | **新增** | A-06 |
| `/register` | `pages/register/register.component.ts` | 已有 | A-02 |
| `/forgot-password` | `pages/forgot-password/forgot-password.component.ts` | 已有 | A-03 |
| `/home` | `pages/home/home.component.ts` | 已有 | E-01/E-02/E-03 |
| `/notify` | `pages/notify/notify.component.ts` | **新增** | F-01～F-04 |
| `/profile` | `pages/account/profile.component.ts` | 已有 | G-01 |
| `/profile/security` | `pages/account/security.component.ts` | 已有 | G-02/G-03 |
| `/admin/role/:id/permission` | `pages/admin/permission.component.ts` | **新增** | H-02 |
| `/admin/user/:id/roles` | `pages/admin/user-role.component.ts` | **新增** | H-03 |
| `/admin/settings/:section` | `pages/admin/settings.component.ts` | **新增** | H-04 |
| `/admin/files` | `pages/admin/file-manager.component.ts` | **新增** | H-05/H-06 |
| `/error/:status` | `pages/error/error.component.ts` | 已有 | B-08/J-03 |
| `/**` | `pages/dynamic/dynamic-page.component.ts` | 已有 | C/D/H-01/H-04/H-07 |

**路由顺序要求**：`/activate`、`/oauth/register` 必须作为**顶层路由**放在 `path: ''`（布局）之前；布局内 `**` 只能作为最后一个子路由，否则新页面会被动态页吞掉。这是现有激活页"不可达"的根因之一。

### 5.2 组件与改造点

| 现有文件 | 改造 |
| --- | --- |
| `layouts/layout.component.ts` | 增加通知铃铛（`/Notify/Count`）、租户下拉、主题/语言菜单；移动端 `nz-drawer` 已有，补抽屉内菜单搜索 |
| `components/menu-search.component.ts` | 已支持名称/拼音/首字母；补高亮命中与"无结果"态 |
| `components/column-setting.component.ts` | `nz-popover` 改 `nz-drawer`；加拖动排序、固定列、恢复默认 |
| `components/ai-assistant.component.ts` | 保留 SSE；补页面上下文 chip、OperationResult 填表、Markdown 表格 |
| `components/field-input.component.ts` | 已覆盖 WidgetType；补 `mapInput`、颜色预设、图标选择、上传预览 |
| `pages/login/login.component.ts` | 检测 `oauthToken` 跳 `/oauth/register`；MFA 令牌存 `sessionStorage`；SSO 错误展示 |
| `pages/dynamic/dynamic-page.component.ts` | 列设置抽屉、ECharts 图表、无 meta 降级、导入结果明细 |
| `pages/home/home.component.ts` | 手绘 SVG 监控改 ECharts；新增 AI 诊断 SSE；布局编辑保留 |
| `pages/account/security.component.ts` | MFA 启用二维码/备用码；注销二次确认输入用户名 |
| `services/app.service.ts` | 主题令牌 + `data-theme`；保留按需加载 dark.css 的策略 |
| `app.routes.ts` | 新增 §5.1 路由，调整顶层/子路由顺序 |

### 5.3 端点清单（只用现有）

| 域 | 端点 |
| --- | --- |
| 认证 | `GET /Auth/LoginConfig`、`GET /Auth/Challenge`、`GET /Auth/Captcha`、`POST /Auth/Login`、`POST /Auth/Register`、`POST /Auth/SendCode`、`POST /Auth/ResetPassword`、`POST /Auth/Logout`、`GET /Auth/Info`、`POST /Auth/SwitchTenant`、`POST /Auth/VerifyContact`、`POST /Auth/CloseAccount` |
| 激活 | `GET /Auth/Activate`（链接）、`POST /Auth/Activate`（验证码）、`POST /Auth/SendActivateCode`、`GET /Auth/OAuthPendingInfo` |
| MFA | `POST /Mfa/Verify`、`GET /Mfa/Status`、`POST /Mfa/Setup`、`POST /Mfa/Activate`、`POST /Mfa/Disable` |
| SSO | `/Sso/Login/{provider}?r=`、`/Sso/UnBind/{provider}`、`/Sso/WxAppLogin`、`/Sso/WxMiniLogin` |
| 菜单/站点 | `GET /Cube/MenuTree`、`GET /Cube/Site`、`GET /Cube/GetPageConfig`、`PUT /Cube/SetPageConfig`、`GET /Cube/AreaChilds`、`GET /Cube/Lookup`、`GET /Cube/Setting` |
| 实体 | `GET /api/{Controller}/meta`、`GET /api/{Controller}`、`POST/PUT/DELETE`、`DELETE /api/{Controller}?ids=`（批量选中）、`GET /api/{Controller}/export?format=`、`POST /api/{Controller}/import`、`POST /api/{Controller}/attachments`、`GET /api/{Controller}/charts` |
| 通知 | `GET /Notify/Count`、`GET /Notify/Recent`、`POST /Notify/StreamTicket` + `GET /Notify/Stream`、`POST /Notify/RegisterDevice`、`POST /Notify/UnregisterDevice`；已读/删除按 `/Notify/*` 现有端点 |
| 系统管理 | `GET /api/Admin/Role/PermissionTree`、`POST /api/Admin/Role/SavePermission`、`PUT /api/Admin/User/{id}`、`/api/Admin/File/*`、`GET /api/Admin/Index/Dashboard`、`POST /api/Admin/Index/SaveWidgetLayout`、`POST /api/Admin/Index/AiDiagnose` |
| AI | `GET /Cube/GetAiConfig`、`POST /Ai/AiChat`、`POST /Ai/OperationResult` |

> 设计稿不新增端点。共享包未封装的（通知、权限树、文件、AI 诊断）按《皮肤功能清单》现有端点自行封装，失败要有错误提示与重试。

### 5.4 `nz-*` 组件映射

| 设计稿结构 | 落地组件 |
| --- | --- |
| `ant-layout` / `ant-layout-sider` / `ant-layout-header` | `nz-layout` / `nz-sider` / `nz-header` |
| `ant-menu` 深色 | `nz-menu nzTheme="dark" nzMode="inline"` |
| `ant-breadcrumb` | `nz-breadcrumb` |
| 多标签 | 现有 `createTab/openTab/closeTab` + `nz-tag`（或 `nz-tabs`，保持现实现） |
| `ant-table` | `nz-table`（`nzShowSizeChanger`、`nzFrontPagination=false`） |
| `ant-form` | `nz-form` + `nz-form-item` + `nz-form-control` |
| `ant-select` / `ant-picker` / `ant-input-number` | `nz-select` / `nz-date-picker` / `nz-input-number` |
| `ant-switch` / `ant-checkbox` / `ant-radio` | `nz-switch` / `nz-checkbox` / `nz-radio-group` |
| `ant-modal` | `nz-modal`；危险确认用 `nzOkDanger` + `nzOnOk` 返回 Promise |
| `ant-drawer` | `nz-drawer`（列设置、筛选、移动菜单） |
| `ant-upload` | `nz-upload`（`nzBeforeUpload` 做类型/大小校验） |
| `ant-steps` / `ant-result` / `ant-empty` / `ant-spin` | `nz-steps` / `nz-result` / `nz-empty` / `nz-spin` |
| 图表 | ECharts 6.1 按需引入，`ResizeObserver` 自适应，切主题 `dispose` 重建 |

## 6. 迁移与风险

| 风险 | 影响 | 处理 |
| --- | --- | --- |
| Angular 19→22 跨三个大版本 | 构建失败、API 弃用、样式类名变化 | 逐版本 `ng update`；每步跑构建/单测/E2E；不一次性跳版 |
| NG-ZORRO 与 Angular 版本错配 | 组件编译失败或运行期异常 | `ng-zorro-antd` 与 Angular 主版本同步升级；锁 peer 版本 |
| standalone/模块迁移 | 现有组件已 standalone；新页面继续 standalone | 不引入 NgModule；路由 `loadComponent` |
| `@newlifex/cube` 0.2.0 兼容性 | 类型/运行时行为变化 | 升级前锁版本并跑共享包测试；必要时先升级共享包 |
| 主题实现 | 现有 `AppService` 切换 body class + dark.css；设计稿用 `data-theme` 令牌 | 统一为 `data-theme` + 令牌；dark.css 按需加载，避免首屏 630KB |
| ECharts 5.6→6.1 | 默认主题、按需引入路径、图表 option 差异 | 先做一屏（工作台）灰度；补 resize/dispose；按需 import |
| 路由 catch-all | 新页面被 `**` 吞掉或需登录 | 新顶层路由放在布局前；`**` 保持最后 |
| 语言切换整页刷新 | 未保存表单丢失 | 切换前检测 dirty 并确认；或后续改为运行时词表 |
| XSS（Markdown/HTML/AI） | 脚本注入 | 统一 sanitize；禁用 `innerHTML` 直出；上传类型/大小校验（J-04） |
| 响应式 | 设计稿用容器查询，落地用媒体查询 | 断点统一 992/640；表格 `scroll-x`；表单单列；侧栏抽屉 |
| 无障碍 | 图标按钮无名称、焦点不可见 | `aria-label`、`:focus-visible`、`role="alertdialog"`、键盘可达 |

## 7. 验收清单

### 7.1 设计稿自检（已执行）

- [x] `<section` = `</section>` = 9，屏幕 id 9 个且唯一。
- [x] `.spec-bar` = 9，每屏含功能编号、标题、用途、等级标签。
- [x] 重复 `id` = 0；页内锚点全部命中；无孤立 `href="#"`。
- [x] 占位文本 / 待办标记 = 0；真实中文数据。
- [x] 1440 与 390 宽度下九屏页面级横向溢出 = 0；表格在容器内横向滚动。
- [x] 浏览器控制台错误 = 0（favicon 用内联 data URI）。
- [x] 明暗切换、宽度切换、`#screen-*` 刷新恢复可用。
- [x] ECharts 在列表（1 图）与工作台（2 图）渲染，切主题重建。

### 7.2 落地验收

| 类别 | 验收点 |
| --- | --- |
| 结构 | 九屏对应路由可直达；刷新保持当前屏/标签；无 404 |
| A 账号 | 登录（密码/短信/邮箱）、错误/限流、验证码刷新、租户；注册；找回；**激活链接与验证码**；**OAuth 回跳注册**；**MFA 验证与恢复**；SSO 成功/失败；退出 |
| B 壳层 | 菜单权限过滤、当前高亮、面包屑、折叠、Ctrl+K 搜索（拼音/首字母）、多标签持久化、主题/语言/租户、403/404、≤992 抽屉 |
| C 列表 | 10 类查询控件、18 组 ItemType、列设置抽屉、批量删除、删除全部（条件）、导出 5 格式、导入 4 格式（含 Zip）、统计行、图表切换、树表、只读、空/加载/错误 |
| D 表单 | 全部控件、必填/长度/格式/JSON 校验、fieldErrors、只读、字段说明、上传预览/下载、未保存确认、保存反馈、单对象配置 |
| E 工作台 | KPI、访问/监控图、系统信息、快捷入口、个人信息、登录/在线、布局拖动/隐藏/恢复/保存/重置、AI 诊断 SSE |
| F 通知 | 铃铛未读、最近消息、分类/已读/时间/关键字、全部已读/删除、偏好、SSE 断线重连/轮询兜底、设备注册/注销 |
| G 个人中心 | 资料保存（主键校验）、头像上传、改密规则、换绑验证码、第三方绑定/解绑、MFA 启停、注销二次确认 |
| H 系统管理 | 权限树（6 位）、角色分配（主角色+角色组）、设置中心（5+4）、文件浏览/上传/压缩/移动/删除、无 meta 降级 |
| J 体验 | 401/403/429、危险确认、按钮权限、XSS 清理、上传限制、11 语词表、暗色对比度、焦点可见 |
| 工程 | `pnpm build`、`pnpm test:unit`、`dotnet build`、E2E 全绿；wwwroot 重新嵌入 |

### 7.3 交付信息

| 项 | 值 |
| --- | --- |
| 设计稿 | `Doc/UI设计/设计稿/Angular/Angular-设计稿.html`，4,148 行 / 412 KB |
| 设计说明 | 本文 |
| 外部依赖 | ng-zorro-antd 19.1.0 CSS（含 dark.css）、FontAwesome 6.7.2、ECharts 6.1.0 |
| 本轮范围 | 只写两个设计文件；不改代码、不跑构建、不提交 git |

---

（完）
