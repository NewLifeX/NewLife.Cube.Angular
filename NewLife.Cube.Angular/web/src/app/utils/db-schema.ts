/**
 * 数据库管理页数据结构与归一化。
 *
 * 后端 DbController 返回 ApiResponse 包裹的数组；这里统一解包并兼容
 * camelCase / PascalCase 字段，页面只负责渲染。
 */

export interface DbItemView {
  name: string;
  type: string;
  typeName: string;
  version: string;
  driver: string;
  driverVersion: string;
  entities: number;
  tables: number;
  backups: number;
  /** 已脱敏的连接串 */
  connStr: string;
}

export interface DbColumnView {
  name: string;
  columnName: string;
  displayName: string;
  type: string;
  length: number;
  precision: number;
  scale: number;
  primaryKey: boolean;
  identity: boolean;
  nullable: boolean;
  unique: boolean;
  description: string;
}

export interface DbSchemaTableView {
  name: string;
  tableName: string;
  displayName: string;
  count: number;
  columns: DbColumnView[];
}

export interface DbDiffView {
  name: string;
  tableName: string;
  displayName: string;
  hasEntityModel: boolean;
  extraColumns: string[];
  xmlFragment: string;
}

function valueOf(obj: Record<string, unknown>, key: string): unknown {
  if (obj[key] !== undefined) return obj[key];
  const lower = key.toLowerCase();
  for (const name of Object.keys(obj)) {
    if (name.toLowerCase() === lower) return obj[name];
  }
  return undefined;
}

function toArray(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (payload && typeof payload === 'object') {
    const data = (payload as Record<string, unknown>).data;
    if (Array.isArray(data)) return data as Record<string, unknown>[];
  }
  return [];
}

const str = (value: unknown) => (value === null || value === undefined ? '' : String(value));
const num = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};
const bool = (value: unknown) => value === true || value === 'true' || value === 1 || value === 'True';

/**
 * 归一化数据库列表。
 *
 * @param payload 接口返回值（ApiResponse 或裸数组）
 * @returns 数据库条目
 */
export function normalizeDbList(payload: unknown): DbItemView[] {
  return toArray(payload).map((e) => {
    const type = str(valueOf(e, 'type'));
    return {
      name: str(valueOf(e, 'name')),
      type,
      typeName: str(valueOf(e, 'typeName')) || type,
      version: str(valueOf(e, 'version')),
      driver: str(valueOf(e, 'driver')),
      driverVersion: str(valueOf(e, 'driverVersion')),
      entities: num(valueOf(e, 'entities')),
      tables: num(valueOf(e, 'tables')),
      backups: num(valueOf(e, 'backups')),
      connStr: str(valueOf(e, 'connStr')),
    };
  });
}

/**
 * 归一化表结构或实体结构列表。
 *
 * @param payload 接口返回值
 * @returns 结构列表
 */
export function normalizeSchemaList(payload: unknown): DbSchemaTableView[] {
  return toArray(payload).map((e) => {
    const rawColumns = valueOf(e, 'columns');
    const columns = Array.isArray(rawColumns) ? (rawColumns as Record<string, unknown>[]) : [];
    return {
      name: str(valueOf(e, 'name')),
      tableName: str(valueOf(e, 'tableName')),
      displayName: str(valueOf(e, 'displayName')),
      count: num(valueOf(e, 'count')),
      columns: columns.map((c) => ({
        name: str(valueOf(c, 'name')),
        columnName: str(valueOf(c, 'columnName')),
        displayName: str(valueOf(c, 'displayName')),
        type: str(valueOf(c, 'type')),
        length: num(valueOf(c, 'length')),
        precision: num(valueOf(c, 'precision')),
        scale: num(valueOf(c, 'scale')),
        primaryKey: bool(valueOf(c, 'primaryKey')),
        identity: bool(valueOf(c, 'identity')),
        nullable: bool(valueOf(c, 'nullable')),
        unique: bool(valueOf(c, 'unique')),
        description: str(valueOf(c, 'description')),
      })),
    };
  });
}

/**
 * 归一化模型差异列表。
 *
 * @param payload 接口返回值
 * @returns 差异列表
 */
export function normalizeDiffList(payload: unknown): DbDiffView[] {
  return toArray(payload).map((e) => {
    const extra = valueOf(e, 'extraColumns');
    return {
      name: str(valueOf(e, 'name')),
      tableName: str(valueOf(e, 'tableName')),
      displayName: str(valueOf(e, 'displayName')),
      hasEntityModel: bool(valueOf(e, 'hasEntityModel')),
      extraColumns: Array.isArray(extra) ? (extra as unknown[]).map(str) : [],
      xmlFragment: str(valueOf(e, 'xmlFragment')),
    };
  });
}

/** 列键标识：自增 > 主键 > 唯一索引 */
export function columnFlag(col: Pick<DbColumnView, 'identity' | 'primaryKey' | 'unique'>): string {
  if (col.identity) return 'AI';
  if (col.primaryKey) return 'PK';
  if (col.unique) return 'UQ';
  return '';
}

/** 精度展示：仅有精度或小数位时输出 (precision, scale) */
export function precisionText(col: Pick<DbColumnView, 'precision' | 'scale'>): string {
  return col.precision > 0 || col.scale > 0 ? `(${col.precision}, ${col.scale})` : '';
}
