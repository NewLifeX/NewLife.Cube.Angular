/**
 * 图表入口与离线地图的纯逻辑（推荐指标 SPA-30r）。
 *
 * 列表页挂载时探测 `{prefix}/charts`，没有数据就不显示图表按钮；
 * 含 `series.type=map` 时用仓库自带的 GeoJSON 注册中国地图，不引用任何在线地图服务。
 */

import type { EChartsOption } from 'echarts';

/** ECharts option 的宽松类型（后端下发的是原始 option） */
export type ChartOption = Record<string, unknown>;

/** 省名简称 → 全称（与地区库全称对照） */
const PROVINCE_ALIAS: Record<string, string> = {
  北京: '北京市',
  天津: '天津市',
  上海: '上海市',
  重庆: '重庆市',
  河北: '河北省',
  山西: '山西省',
  辽宁: '辽宁省',
  吉林: '吉林省',
  黑龙江: '黑龙江省',
  江苏: '江苏省',
  浙江: '浙江省',
  安徽: '安徽省',
  福建: '福建省',
  江西: '江西省',
  山东: '山东省',
  河南: '河南省',
  湖北: '湖北省',
  湖南: '湖南省',
  广东: '广东省',
  海南: '海南省',
  四川: '四川省',
  贵州: '贵州省',
  云南: '云南省',
  陕西: '陕西省',
  甘肃: '甘肃省',
  青海: '青海省',
  台湾: '台湾省',
  内蒙古: '内蒙古自治区',
  广西: '广西壮族自治区',
  西藏: '西藏自治区',
  宁夏: '宁夏回族自治区',
  新疆: '新疆维吾尔自治区',
  香港: '香港特别行政区',
  澳门: '澳门特别行政区',
};

/** 省级行政区后缀，按长度从长到短匹配 */
const PROVINCE_SUFFIX = /(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市)$/u;

/**
 * 把地区名归一成 GeoJSON 用的简称。
 *
 * 地图数据用「北京」「内蒙古」这类简称，地区库是「北京市」「内蒙古自治区」全称；
 * 数据侧与地图侧都过一遍本函数，名称就能对上。
 *
 * @param name 地区名（全称、简称均可）
 * @returns 简称；无法识别时原样返回
 */
export function toProvinceShortName(name: string): string {
  const text = (name ?? '').trim();
  if (!text) return text;
  const short = text.replace(PROVINCE_SUFFIX, '');
  // 简称本身在别名表里（如「内蒙古」）直接返回；全称去后缀后同样命中
  return PROVINCE_ALIAS[short] ? short : text;
}

/** 地图注册名，与 ECharts map 类型、散点 coordinateSystem 共用 */
export const CHINA_MAP_NAME = 'china';

/** option 是否为地图图表 */
export function hasMapSeries(option: ChartOption | null | undefined): boolean {
  const series = option?.series;
  return Array.isArray(series) && series.some((item) => (item as Record<string, unknown>)?.type === 'map');
}

/** 图表列表是否含地图图表 */
export function containsMapChart(options: ChartOption[]): boolean {
  return options.some((option) => hasMapSeries(option));
}

/**
 * 地图系列数据对齐 GeoJSON 简称。
 *
 * 只改 `type=map` 的系列名，散点（经纬度）原样保留；非地图 option 原样返回。
 *
 * @param option 原始 option
 * @returns 简称归一后的 option
 */
export function normalizeMapOption<T extends ChartOption>(option: T): T {
  const series = option?.series;
  if (!Array.isArray(series)) return option;

  const next = series.map((one) => {
    const item = one as Record<string, unknown>;
    if (item?.type !== 'map' || !Array.isArray(item['data'])) return one;
    return {
      ...item,
      data: (item['data'] as Array<Record<string, unknown>>).map((row) => ({
        ...row,
        name: toProvinceShortName(String(row['name'] ?? '')),
      })),
    };
  });
  return { ...option, series: next };
}

/**
 * 地图组件的 geo 配置。
 *
 * 后端地图图表的散点用 `coordinateSystem=geo`，但只下发 map 系列本身；
 * 这里给地图补一个同名 geo 组件，散点才能落到地图坐标系上。
 *
 * @param option 原始 option（含 map 系列）
 * @returns 补好 geo 的 option
 */
export function withChinaGeo<T extends ChartOption>(option: T): T {
  if (!hasMapSeries(option)) return option;
  if (option['geo']) return option;
  const series = option['series'] as Array<Record<string, unknown>>;
  const mapSeries = series.find((item) => item?.type === 'map');
  const roam = mapSeries?.['roam'] === true;
  return {
    ...option,
    geo: {
      map: CHINA_MAP_NAME,
      roam,
      label: { show: false },
      itemStyle: { areaColor: '#f5f5f5', borderColor: '#cccccc' },
    },
  };
}

/**
 * 图表接口响应 → option 数组。
 *
 * `getChartData` 返回的是整个 `ApiResponse` 信封（`{code,data:[...]}`），
 * 也可能被上游剥过一次只剩裸数组，两种都要接受。
 *
 * @param payload 接口响应或数组
 * @returns option 数组；空数据返回空数组
 */
export function toChartOptions(payload: unknown): ChartOption[] {
  const body = payload as { data?: unknown } | null | undefined;
  const list = Array.isArray(payload) ? payload : Array.isArray(body?.data) ? body!.data : null;
  if (!list) return [];
  return (list as unknown[]).filter((item): item is ChartOption => !!item && typeof item === 'object');
}

/** 供 ECharts setOption 使用的类型转换 */
export function asEchartsOption(option: ChartOption): EChartsOption {
  return option as unknown as EChartsOption;
}
