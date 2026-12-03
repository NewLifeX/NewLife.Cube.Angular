/**
 * AI 助手通用工具：目标页面解析、会话号、查询条件编码、SSE 解析与 run_js 结果序列化。
 *
 * 协议与魔方 MVC `ai-assistant.js`、Cube.Vue `AiAssistant.vue` 保持一致：
 * POST /Ai/AiChat（携带 area/controller 目标页面）→ SSE 事件流；
 * run_js 结果回传 POST /Ai/OperationResult。
 */

/** SSE 事件（只声明前端关心的字段，其余事件类型按需忽略） */
export interface AiSseEvent {
  /** 事件类型 */
  type?: string;
  /** 增量文本 */
  content?: string;
  /** 工具调用编号 */
  toolCallId?: string;
  /** 工具名称 */
  name?: string;
  /** 错误消息 */
  message?: string;
  /** 工具结果（fill_form 为 JSON 字符串） */
  result?: string;
  /** 浏览器操作检查点编号 */
  checkpointId?: string;
  /** 浏览器操作脚本 */
  script?: string;
  /** 其它后端字段 */
  [key: string]: unknown;
}

/** 目标页面（区域 + 控制器） */
export interface AiTarget {
  area: string;
  controller: string;
}

/** AI 会话号在 sessionStorage 中的键前缀（按页面隔离） */
export const AI_SESSION_PREFIX = 'cube-ai-session:';

/** 页面路径 → 目标页面区域与控制器 */
export function parseAiTarget(pathname: string): AiTarget {
  const segments = (pathname || '').split('?')[0].split('/').filter(Boolean);
  const controller = segments.length ? segments[segments.length - 1] : '';
  const area = segments.length > 1 ? segments.slice(0, -1).join('/') : '';
  return { area, controller };
}

/** 生成页面会话键 */
export function aiSessionKey(pathname: string): string {
  return AI_SESSION_PREFIX + (pathname || '/');
}

/** 读取或创建当前页面的会话号 */
export function loadAiSessionId(pathname: string, storage?: Storage | null): string {
  const store = storage === undefined ? defaultSessionStorage() : storage;
  const key = aiSessionKey(pathname);
  let sid = '';
  try {
    sid = store?.getItem(key) ?? '';
  } catch {
    /* 隐私模式等读取失败时按无会话处理 */
  }
  if (!sid) {
    sid = 's' + Date.now() + Math.random().toString(16).substring(2, 8);
    try {
      store?.setItem(key, sid);
    } catch {
      /* 写入失败时仍返回一次性会话号 */
    }
  }
  return sid;
}

/** 清空当前页面会话号并创建新会话 */
export function resetAiSessionId(pathname: string, storage?: Storage | null): string {
  const store = storage === undefined ? defaultSessionStorage() : storage;
  try {
    store?.removeItem(aiSessionKey(pathname));
  } catch {
    /* ignore */
  }
  return loadAiSessionId(pathname, store);
}

/** 安全获取默认 sessionStorage */
function defaultSessionStorage(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

/** 查询参数 → 后端约定的 Base64 `_query` */
export function encodeAiQuery(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === null || value === undefined || value === '') continue;
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== null && item !== undefined && item !== '') search.append(key, String(item));
      }
    } else {
      search.append(key, String(value));
    }
  }
  const text = search.toString();
  if (!text) return '';

  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** 逐块解析 SSE 文本缓冲 */
export function parseSseChunk(buffer: string, chunk: string): { buffer: string; events: AiSseEvent[] } {
  const merged = (buffer || '') + (chunk || '');
  const lines = merged.split('\n');
  const rest = lines.pop() ?? '';
  const events: AiSseEvent[] = [];

  for (const line of lines) {
    const raw = line.trim();
    if (!raw.startsWith('data:')) continue;
    const payload = raw.substring(5).trim();
    if (!payload) continue;
    try {
      const json = JSON.parse(payload) as AiSseEvent;
      if (json) events.push(json);
    } catch {
      /* 非法 JSON 行直接忽略，避免打断流式对话 */
    }
  }

  return { buffer: rest, events };
}

/** 序列化 run_js 脚本执行结果，处理循环引用、函数等无法 JSON 化的值 */
export function serializeAiResult(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (typeof value === 'function') return '[Function]';
  if (typeof value === 'symbol' || typeof value === 'bigint') return String(value);
  if (typeof value === 'object') {
    try {
      const text = JSON.stringify(value);
      return text === undefined ? String(value) : text;
    } catch {
      return String(value);
    }
  }
  return JSON.stringify(value);
}

/** 大小写不敏感的字段键解析：优先已有键，其次小驼峰 */
export function resolveFillKey(model: Record<string, unknown>, name: string): string {
  if (Object.prototype.hasOwnProperty.call(model, name)) return name;
  const lower = name.toLowerCase();
  for (const key of Object.keys(model)) {
    if (key.toLowerCase() === lower) return key;
  }
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/**
 * 把 AI 填表值合并进表单模型。
 *
 * AI 下发的键是字段元数据的 PascalCase 名，表单模型多为 camelCase；
 * 这里按已有键大小写不敏感匹配，未命中时写入小驼峰键。
 *
 * @returns 合并的字段数量
 */
export function mergeAiFillValues(
  model: Record<string, unknown>,
  values: Record<string, unknown> | null | undefined,
): number {
  if (!values || typeof values !== 'object') return 0;
  let count = 0;
  for (const [key, value] of Object.entries(values)) {
    if (!key) continue;
    model[resolveFillKey(model, key)] = value;
    count++;
  }
  return count;
}
