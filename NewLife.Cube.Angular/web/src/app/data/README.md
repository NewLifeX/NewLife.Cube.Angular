# china.json — 中国省级行政区边界 GeoJSON

本目录的 `china.json` 是随包发布的离线地图数据，供列表页图表（SPA-30r）在
`series.type=map` 时注册中国地图使用。前端只在首次出现地图图表时按需
`import('../../data/china.json')`，**不引用任何在线地图服务**。

## 来源

- 包名：`china-geojson` v1.0.0
- 作者：sima.zhang1990@gmail.com
- 仓库：https://github.com/antvis/china-geojson
- 文件：`src/geojson/china.json`（FeatureCollection，35 个 features，含南海诸岛）

## 许可

上游 `package.json` 声明 `"licenses": "MIT"`，本仓库按 MIT 许可随源码分发该数据文件。
如需重新生成或升级数据，请从上游仓库获取并保留本说明。

## 坐标与命名约定

- `features[].properties.name` 使用行政区简称（如 `北京`、`内蒙古`、`广西`），
  不含「省/市/自治区」后缀。
- 地区库与后端下发的是全称（如 `北京市`、`内蒙古自治区`），因此前端在注册前
  用 `utils/chart-map.ts` 的 `toProvinceShortName` 做一次归一，两侧才能对齐着色。
