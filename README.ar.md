# NewLife.Cube.Angular - واجهة Angular 19 + NG-ZORRO لـ NewLife.Cube

![Nuget](https://img.shields.io/nuget/v/newlife.cube.angular?logo=nuget)
![Nuget (with prereleases)](https://img.shields.io/nuget/vpre/newlife.cube.angular?label=dev%20nuget&logo=nuget)
![GitHub License](https://img.shields.io/github/license/NewLifeX/NewLife.Cube.Angular?logo=github)

<!-- lang:start -->
🌐 [English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Español](README.es.md) | [Deutsch](README.de.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [Português](README.pt.md) | [Русский](README.ru.md) | [한국어](README.ko.md)
<!-- lang:end -->

**واجهة Angular** لواجهة Web API للجيل الثالث من Cube (NewLife.Cube)، تُقدَّم كحزمة NuGet ومستودع مستقلين. مبنية على **Angular 19 + NG-ZORRO**، وتعرض القوائم والنماذج المدفوعة بالبيانات الوصفية وتتبع مواصفة تصميم واجهات Cube.

## أبرز المزايا

- جاهز للاستخدام: أضف مرجع حزمة NuGet وشغّل `AddCube` + `UseCube` لتصبح لوحة الإدارة المدمجة متاحة؛ دون الحاجة إلى ملفات واجهة أمامية فعلية.
- مدفوع بالبيانات الوصفية: تُعرض القوائم والنماذج والبحث والتفاصيل من `meta` الخلفية؛ وإضافة كيان جديد لا تتطلب عملًا على الواجهة الأمامية.
- نواة npm مشتركة: تستخدم `@newlifex/cube` لواجهة API ومنطق الصفحات وربط الحقول والمصادقة؛ وتُشارك النواة بين جميع واجهات Cube.
- تبديل الواجهة: يكتشف Cube حزم الواجهات المرتبطة تلقائيًا؛ ويمكن التبديل عبر إعداد `SpaSkin`.

## بدء سريع

أضف مرجع `NewLife.Cube` و`NewLife.Cube.Angular` ثم شغّل المضيف:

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

## التطوير المحلي

شغّل الخادم الخلفي التجريبي وخادم Vite:

```bash
# backend (SQLite, http://localhost:7126)
dotnet run --project CubeDemo/AngularCubeDemo.csproj

# frontend (http://localhost:5184)
cd NewLife.Cube.Angular/web
pnpm install
pnpm dev
```

### قناة الحدود المحلية

.NET: يستخدم `dotnet build 魔方Angular.slnx -p:UseLocalNewLifeSource=true` مصدر `../NewLife.Cube` المجاور. npm: يبدّل `pnpm link:local` / `pnpm unlink:local` إلى `../NewLife.Cube/packages/cube` والعكس.

## البناء والاختبار

ابنِ أصول الواجهة الأمامية ونفّذ الفحوصات ثم حزم NuGet:

```bash
cd NewLife.Cube.Angular/web
pnpm build
pnpm test:unit

dotnet build 魔方Angular.slnx -c Release
dotnet pack NewLife.Cube.Angular/NewLife.Cube.Angular.csproj -c Release -o out
```

## النشر

يبني CI الواجهة الأمامية ويضمّن `wwwroot` في DLL ثم ينشر `NewLife.Cube.Angular` إلى NuGet.

## المستودعات ذات الصلة

| المستودع | الوصف |
| --- | --- |
| [NewLife.Cube](https://github.com/NewLifeX/NewLife.Cube) | نواة Cube وحزمة npm `@newlifex/cube` ومواصفة الواجهات. |
| [NewLife.Cube.React](https://github.com/NewLifeX/NewLife.Cube.React) | واجهة React (React 19 + Ant Design). |
| [NewLife.Cube.Angular](https://github.com/NewLifeX/NewLife.Cube.Angular) | واجهة NG-ZORRO. |
| [NewLife.Cube.Soybean](https://github.com/NewLifeX/NewLife.Cube.Soybean) | واجهة Soybean Admin. |

## License

MIT
