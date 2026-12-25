import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const nativeRequire: NodeRequire = eval('require');

export type AttemptLog = {
  channel: string;
  plugin: string;
  ok: boolean;
  message: string;
  ms: number;
};

export type MediaCandidate = {
  url: string;
  headers?: Record<string, string>;
  format?: string;
  channel: string;
  plugin: string;
};

type PluginInstance = {
  key: string;
  name: string;
  platform: string;
  exports: any;
  getMediaSource?: (...args: any[]) => any;
};

const ALLOWED_MODULES = new Set([
  'axios',
  'crypto-js',
  'he',
  'cheerio',
  'dayjs',
  'qs',
  'big-integer',
  'webdav',
]);

const GITHUB_CHANNEL = 'github-netease-api';
const memoryStore = new Map<string, string>();
let cachedPlugins: PluginInstance[] | null = null;

function pluginDir() {
  return path.join(process.cwd(), 'plugins');
}

function buildEnv() {
  let userVars: Record<string, any> = {};
  try {
    if (process.env.MUSICFREE_USER_VARS) {
      userVars = JSON.parse(process.env.MUSICFREE_USER_VARS);
    }
  } catch {
    
  }

  return {
    getUserVariables: () => ({ ...userVars }),
    setUserVariables: (v: Record<string, any>) => {
      userVars = { ...userVars, ...(v || {}) };
    },
    getAppVariables: () => ({
      version: '0.5.0',
      build: 'web',
      platform: 'web',
      isMobile: false,
    }),
    getState: () => ({ userVariables: { ...userVars } }),
    getPluginConfig: () => ({}),
    getLocalStorageItem: (k: string) => memoryStore.get(String(k)) ?? null,
    setLocalStorageItem: (k: string, v: string) => {
      memoryStore.set(String(k), String(v));
    },
    removeLocalStorageItem: (k: string) => {
      memoryStore.delete(String(k));
    },
    notify: () => {},
    alert: () => {},
    toast: () => {},
    getRequestHeaders: () => ({}),
    getUserAgent: () =>
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  };
}

function createPluginContext() {
  const moduleObj: { exports: any } = { exports: {} };
  const env = buildEnv();
  const sandbox: any = {
    module: moduleObj,
    exports: moduleObj.exports,
    env,
    require: (id: string) => {
      if (!ALLOWED_MODULES.has(id)) {
        throw new Error(`模块不在白名单: ${id}`);
      }
      return nativeRequire(id);
    },
    console: {
      log: () => {},
      info: () => {},
      warn: () => {},
      error: () => {},
      debug: () => {},
    },
    Buffer,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortController,
    AbortSignal,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    fetch,
    Headers,
    Request,
    Response,
    FormData,
    process: {
      env: { NODE_ENV: process.env.NODE_ENV || 'production' },
      version: process.version,
      platform: 'linux',
    },
  };
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  return { sandbox, moduleObj };
}

export function loadPlugins(): PluginInstance[] {
  if (cachedPlugins) return cachedPlugins;

  const dir = pluginDir();
  let order: string[] = [];
  try {
    order = JSON.parse(fs.readFileSync(path.join(dir, 'order.json'), 'utf8'));
  } catch {
    order = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.js'))
      .sort();
  }

  const plugins: PluginInstance[] = [];
  for (const file of order) {
    const full = path.join(dir, file);
    if (!fs.existsSync(full) || !file.endsWith('.js')) continue;
    try {
      const code = fs.readFileSync(full, 'utf8');
      const { sandbox, moduleObj } = createPluginContext();
      vm.runInNewContext(code, sandbox, { filename: file, timeout: 5000 });
      const exp = moduleObj.exports && typeof moduleObj.exports === 'object'
        ? moduleObj.exports
        : sandbox.exports;
      const methods = exp?.methods || exp || {};
      const getMediaSource =
        typeof methods.getMediaSource === 'function'
          ? methods.getMediaSource.bind(methods)
          : typeof exp?.getMediaSource === 'function'
            ? exp.getMediaSource.bind(exp)
            : undefined;

      plugins.push({
        key: file,
        name: String(exp?.name || file.replace(/\.js$/i, '')),
        platform: String(exp?.platform || 'unknown'),
        exports: exp,
        getMediaSource,
      });
    } catch (e) {
      
      plugins.push({
        key: file,
        name: file.replace(/\.js$/i, ''),
        platform: 'load-failed',
        exports: null,
        getMediaSource: undefined,
      });
    }
  }

  cachedPlugins = plugins;
  return plugins;
}

export function listChannels() {
  const plugins = loadPlugins();
  return [
    ...plugins.map((p) => ({
      key: p.key,
      name: p.name,
      platform: p.platform,
      supported: Boolean(p.getMediaSource),
    })),
    {
      key: GITHUB_CHANNEL,
      name: 'GitHub 原版网易云 API',
      platform: 'netease',
      supported: true,
    },
  ];
}

function extractUrl(res: any): { url?: string; headers?: Record<string, string>; format?: string } {
  if (!res) return {};
  if (typeof res === 'string') return { url: res };
  if (Array.isArray(res)) {
    for (const item of res) {
      const found = extractUrl(item);
      if (found.url) return found;
    }
    return {};
  }
  const url = typeof res.url === 'string'
    ? res.url
    : typeof res.src === 'string'
      ? res.src
      : typeof res.sourceUrl === 'string'
        ? res.sourceUrl
        : undefined;
  return {
    url,
    headers: res.headers && typeof res.headers === 'object' ? res.headers : undefined,
    format: typeof res.format === 'string' ? res.format : undefined,
  };
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label}超时 ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function tryPlugin(
  plugin: PluginInstance,
  item: Record<string, any>,
  quality: string,
  timeoutMs: number
): Promise<{ candidate?: MediaCandidate; log: AttemptLog }> {
  const start = Date.now();
  if (!plugin.getMediaSource) {
    return {
      log: {
        channel: plugin.key,
        plugin: plugin.name,
        ok: false,
        message: plugin.platform === 'load-failed' ? '插件加载失败' : '该插件无 getMediaSource 方法',
        ms: Date.now() - start,
      },
    };
  }
  try {
    const res = await withTimeout(
      Promise.resolve().then(() => plugin.getMediaSource!(item, quality)),
      timeoutMs,
      plugin.key
    );
    const { url, headers, format } = extractUrl(res);
    if (!url || !/^https?:\/\//i.test(url)) {
      throw new Error('未返回有效音频地址');
    }
    return {
      candidate: {
        url,
        headers,
        format,
        channel: plugin.key,
        plugin: plugin.name,
      },
      log: {
        channel: plugin.key,
        plugin: plugin.name,
        ok: true,
        message: `命中：${url.slice(0, 120)}`,
        ms: Date.now() - start,
      },
    };
  } catch (e) {
    return {
      log: {
        channel: plugin.key,
        plugin: plugin.name,
        ok: false,
        message: e instanceof Error ? e.message.slice(0, 180) : String(e).slice(0, 180),
        ms: Date.now() - start,
      },
    };
  }
}

async function tryGithubNetease(
  item: Record<string, any>,
  timeoutMs: number
): Promise<{ candidate?: MediaCandidate; log: AttemptLog }> {
  const start = Date.now();
  const id = String(item.id || '');
  if (!/^\d+$/.test(id)) {
    return {
      log: {
        channel: GITHUB_CHANNEL,
        plugin: 'GitHub 原版网易云 API',
        ok: false,
        message: '非网易数字歌曲 ID，跳过',
        ms: Date.now() - start,
      },
    };
  }
  const url = `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(id)}.mp3`;
  try {
    const res = await withTimeout(
      fetch(url, {
        method: 'HEAD',
        redirect: 'manual',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Referer: 'https://music.163.com/',
        },
      }),
      timeoutMs,
      GITHUB_CHANNEL
    );
    const location = res.headers.get('location');
    const audio = (res.headers.get('content-type') || '').includes('audio');
    if (res.status === 302 && location) {
      return {
        candidate: {
          url,
          format: 'mp3',
          channel: GITHUB_CHANNEL,
          plugin: 'GitHub 原版网易云 API',
        },
        log: {
          channel: GITHUB_CHANNEL,
          plugin: 'GitHub 原版网易云 API',
          ok: true,
          message: `命中外链重定向：${location.slice(0, 120)}`,
          ms: Date.now() - start,
        },
      };
    }
    if (res.ok && audio) {
      return {
        candidate: {
          url,
          format: 'mp3',
          channel: GITHUB_CHANNEL,
          plugin: 'GitHub 原版网易云 API',
        },
        log: {
          channel: GITHUB_CHANNEL,
          plugin: 'GitHub 原版网易云 API',
          ok: true,
          message: '命中直链音频',
          ms: Date.now() - start,
        },
      };
    }
    throw new Error(`外链不可用（HTTP ${res.status}，可能无版权或需 VIP）`);
  } catch (e) {
    return {
      log: {
        channel: GITHUB_CHANNEL,
        plugin: 'GitHub 原版网易云 API',
        ok: false,
        message: e instanceof Error ? e.message.slice(0, 180) : String(e).slice(0, 180),
        ms: Date.now() - start,
      },
    };
  }
}

export async function resolveWithFallback<T>(
  song: { title: string; artist?: string | null; album?: string | null; sourceId: string; platform: string },
  consume: (candidate: MediaCandidate) => Promise<T>,
  options?: { batchSize?: number; timeoutMs?: number; quality?: string }
): Promise<{ result?: T; logs: AttemptLog[] }> {
  const batchSize = options?.batchSize ?? 5;
  const timeoutMs = options?.timeoutMs ?? 7000;
  const quality = options?.quality ?? 'standard';

  const plugins = loadPlugins();
  const item: Record<string, any> = {
    id: song.sourceId,
    title: song.title,
    artist: song.artist || '',
    album: song.album || '',
    sourceId: song.sourceId,
    platform: song.platform,
    artwork: '',
    duration: 0,
  };

  const logs: AttemptLog[] = [];

  async function tryCandidate(
    candidate: MediaCandidate,
    baseLog: AttemptLog
  ): Promise<{ result?: T; log: AttemptLog }> {
    const start = Date.now();
    try {
      const result = await consume(candidate);
      return { result, log: baseLog };
    } catch (e) {
      return {
        log: {
          ...baseLog,
          ok: false,
          message: `地址不可用：${
            e instanceof Error ? e.message.slice(0, 150) : String(e).slice(0, 150)
          }`,
          ms: Date.now() - start,
        },
      };
    }
  }

  for (let i = 0; i < plugins.length; i += batchSize) {
    const batch = plugins.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map((p) => tryPlugin(p, item, quality, timeoutMs))
    );
    
    for (const r of results) {
      if (r.candidate) {
        const out = await tryCandidate(r.candidate, r.log);
        logs.push(out.log);
        if (out.result !== undefined) return { result: out.result, logs };
      } else {
        logs.push(r.log);
      }
    }
  }

  const gh = await tryGithubNetease(item, timeoutMs);
  if (gh.candidate) {
    const out = await tryCandidate(gh.candidate, gh.log);
    logs.push(out.log);
    if (out.result !== undefined) return { result: out.result, logs };
  } else {
    logs.push(gh.log);
  }

  return { logs };
}
