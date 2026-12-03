# NewLife.Cube.Angular - 魔方 Angular 19 + NG-ZORRO 皮肤

![Nuget](https://img.shields.io/nuget/v/newlife.cube.angular?logo=nuget)
![Nuget (with prereleases)](https://img.shields.io/nuget/vpre/newlife.cube.angular?label=dev%20nuget&logo=nuget)
![GitHub License](https://img.shields.io/github/license/NewLifeX/NewLife.Cube.Angular?logo=github)

<!-- lang:start -->
🌐 [English](README.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [Português](README.pt.md) | [Русский](README.ru.md) | [한국어](README.ko.md) | [العربية](README.ar.md)
<!-- lang:end -->

魔方（NewLife.Cube）第三代 WebAPI 前端的 **Angular 皮肤**，独立 NuGet 包 + 独立仓库。基于 **Angular 19 + NG-ZORRO**，由后端字段元数据驱动列表与表单，符合魔方皮肤设计规范。

## 亮点

- 开箱即用：引用 NuGet 包，`AddCube` + `UseCube` 后即可获得完整管理后台，构建产物嵌入 DLL，无物理文件依赖。
- 字段元数据驱动：列表、表单、搜索与详情全部由后端 `meta` 动态渲染，新增实体无需前端开发。
- 共享 npm 核心：基于 `@newlifex/cube` 的 API、页面逻辑、字段映射与认证，多皮肤共享框架无关核心。
- 多皮肤切换：魔方自动发现已引用的皮肤包，通过 `SpaSkin` 设置切换。
- 功能对齐 Cube.Vue / Cube.React：登录（验证码、MFA、租户、OAuth）、注册、找回密码、账号激活、工作台、账号中心（资料/安全）、树形表格、列设置、导入导出、开发操作、菜单搜索、多标签页、主题与界面语言。
- 双层测试：Node.js 内置测试运行器（`node --test`）覆盖工具模块，Playwright 覆盖登录、导航、实体列表/表单、树形表格、配置页、菜单/主题/语言、账号中心与 AI 助手面板。

## 文档索引

- [需求文档](Doc/需求文档.md)
- [功能清单](Doc/功能清单.md)
- [架构设计](Doc/架构设计.md)
- [多语言 README 规范](Doc/README多语言规范.md)

## 快速开始

引用 `NewLife.Cube` 与 `NewLife.Cube.Angular`，启动宿主即可：

```bash
dotnet add package NewLife.Cube
dotnet add package NewLife.Cube.Angular
```

```csharp
services.AddCube();

var app = builder.Build();
app.UseCube(app.Environment);
app.MapControllers();
app.Run();
```

## 本地开发

同时启动演示后端与 Vite 开发服务器：

```bash
# backend (SQLite, http://localhost:7126)
dotnet run --project CubeDemo/AngularCubeDemo.csproj

# frontend (http://localhost:5184)
cd NewLife.Cube.Angular/web
pnpm install
pnpm dev
```

### 本地边界通道

.NET：`dotnet build 魔方Angular.slnx -p:UseLocalNewLifeSource=true` 切到同级 `../NewLife.Cube` 源码。npm：`pnpm link:local` / `pnpm unlink:local` 在 `../NewLife.Cube/packages/cube` 与发布版之间切换。

## 构建与测试

构建前端、运行检查并打包 NuGet：

```bash
cd NewLife.Cube.Angular/web
pnpm build
pnpm test:unit

dotnet build 魔方Angular.slnx -c Release
dotnet pack NewLife.Cube.Angular/NewLife.Cube.Angular.csproj -c Release -o out
```

### E2E 测试

`E2ETest/` 下的 Playwright 套件覆盖菜单全部页面，以及增删改查、配置、权限与导航交互：

```bash
# 演示站点（SQLite，http://localhost:7126）
dotnet run --project CubeDemo/AngularCubeDemo.csproj

cd E2ETest
pnpm install
pnpm exec playwright install chromium
pnpm test
```

站点端口不同可设置 `E2E_BASE_URL`（如 `http://localhost:7117`）；站点已在运行时设置 `E2E_NO_WEBSERVER=1`。管理员账号通过 `ADMIN_USER` / `ADMIN_PASS` 指定，默认 `admin` / `admin`。

## 发布

CI 先构建前端并把 `wwwroot` 嵌入 DLL，再打包发布 `NewLife.Cube.Angular` 到 NuGet。

## 相关仓库

| 仓库 | 说明 |
| --- | --- |
| [NewLife.Cube](https://github.com/NewLifeX/NewLife.Cube) | 魔方核心、共享 npm 包 `@newlifex/cube` 与皮肤设计规范。 |
| [NewLife.Cube.React](https://github.com/NewLifeX/NewLife.Cube.React) | React 皮肤（React 19 + Ant Design）。 |
| [NewLife.Cube.Angular](https://github.com/NewLifeX/NewLife.Cube.Angular) | NG-ZORRO 皮肤。 |
| [NewLife.Cube.Soybean](https://github.com/NewLifeX/NewLife.Cube.Soybean) | Soybean Admin 皮肤。 |

## License

MIT
