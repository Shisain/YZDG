import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { resolveWithFallback, type AttemptLog } from './runtime';

export type JobItemStatus = 'pending' | 'downloading' | 'done' | 'failed';

export type JobItem = {
  songId: string;
  title: string;
  artist: string;
  platform: string;
  sourceId: string;
  status: JobItemStatus;
  filename?: string;
  size?: number;
  channel?: string;
  plugin?: string;
  message?: string;
  logs: AttemptLog[];
};

export type DownloadJob = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: 'queued' | 'running' | 'done' | 'partial' | 'failed';
  total: number;
  done: number;
  failed: number;
  folderName: string;
  items: JobItem[];
};

export type SongForDownload = {
  id: string;
  title: string;
  artist?: string | null;
  platform: string;
  sourceId: string;
};

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 60000;
const JOB_TTL_MS = 24 * 60 * 60 * 1000;

function jobsRoot() {
  return path.join(process.cwd(), 'data', 'download-jobs');
}

function jobDir(jobId: string) {
  if (!/^[a-f0-9]{16}$/.test(jobId)) throw new Error('无效任务 ID');
  return path.join(jobsRoot(), jobId);
}

function jobFile(jobId: string) {
  return path.join(jobDir(jobId), 'job.json');
}

function reportFile(jobId: string) {
  return path.join(jobDir(jobId), '下载报告.txt');
}

function sanitizeName(value: string, maxLen = 70) {
  return String(value || '')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen) || '未知';
}

function folderStamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function saveJob(job: DownloadJob) {
  job.updatedAt = new Date().toISOString();
  fs.mkdirSync(jobDir(job.id), { recursive: true });
  fs.writeFileSync(jobFile(job.id), JSON.stringify(job, null, 2), 'utf8');
}

export function getDownloadJob(jobId: string): DownloadJob | null {
  try {
    const raw = fs.readFileSync(jobFile(jobId), 'utf8');
    return JSON.parse(raw) as DownloadJob;
  } catch {
    return null;
  }
}

export function getJobItemFile(jobId: string, index: number) {
  const job = getDownloadJob(jobId);
  if (!job) return null;
  const item = job.items[index];
  if (!item || item.status !== 'done' || !item.filename) return null;
  const full = path.join(jobDir(jobId), item.filename);
  if (!fs.existsSync(full)) return null;
  return { full, filename: item.filename, item };
}

export function getJobReportFile(jobId: string) {
  const full = reportFile(jobId);
  return fs.existsSync(full) ? full : null;
}

function cleanupOldJobs() {
  try {
    const root = jobsRoot();
    if (!fs.existsSync(root)) return;
    const now = Date.now();
    for (const name of fs.readdirSync(root)) {
      if (!/^[a-f0-9]{16}$/.test(name)) continue;
      const file = jobFile(name);
      try {
        const stat = fs.statSync(file);
        if (now - stat.mtimeMs > JOB_TTL_MS) {
          fs.rmSync(jobDir(name), { recursive: true, force: true });
        }
      } catch {
        
      }
    }
  } catch {
    
  }
}

function writeReport(job: DownloadJob) {
  const lines: string[] = [
    '衍中点歌 · 批量下载报告',
    `任务编号：${job.id}`,
    `创建时间：${job.createdAt}`,
    `文件夹名：${job.folderName}`,
    `成功：${job.done} / ${job.total}，失败：${job.failed}`,
    '',
    '------------------------------------------------------------',
    '',
  ];
  job.items.forEach((item, idx) => {
    lines.push(`${idx + 1}. ${item.title}${item.artist ? ' - ' + item.artist : ''}`);
    lines.push(`   平台：${item.platform}  ID：${item.sourceId}`);
    lines.push(`   状态：${item.status === 'done' ? '成功' : '失败'}`);
    if (item.status === 'done') {
      lines.push(`   文件：${item.filename}`);
      lines.push(`   命中通道：${item.plugin} (${item.channel})`);
    } else {
      lines.push(`   原因：${item.message || '全部通道均失败'}`);
    }
    if (item.logs.length > 0) {
      lines.push('   尝试记录：');
      for (const l of item.logs) {
        lines.push(`     - ${l.ok ? '成功' : '失败'} ${l.channel}: ${l.message} (${l.ms}ms)`);
      }
    }
    lines.push('');
  });
  fs.writeFileSync(reportFile(job.id), '\ufeff' + lines.join('\r\n'), 'utf8');
}

function detectExt(url: string, contentType: string) {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('flac')) return 'flac';
  if (ct.includes('m4a') || ct.includes('mp4')) return 'm4a';
  if (ct.includes('ogg')) return 'ogg';
  if (ct.includes('wav')) return 'wav';
  const m = url.split('?')[0].match(/\.(mp3|flac|m4a|ogg|wav|aac)$/i);
  return m ? m[1].toLowerCase() : 'mp3';
}

async function downloadOne(job: DownloadJob, index: number, song: SongForDownload) {
  const item = job.items[index];
  item.status = 'downloading';
  saveJob(job);

  try {
    const { result, logs } = await resolveWithFallback(
      song,
      async (candidate) => {
        const res = await fetch(candidate.url, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Referer: 'https://music.163.com/',
            ...(candidate.headers || {}),
          },
          redirect: 'follow',
          signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
        });

        if (!res.ok) {
          throw new Error(`音频下载失败：HTTP ${res.status}`);
        }

        const contentLength = Number(res.headers.get('content-length') || 0);
        if (contentLength > MAX_FILE_BYTES) {
          throw new Error('音频文件超过 50MB 上限');
        }

        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length < 1024) {
          throw new Error(`音频内容异常（仅 ${buf.length} 字节，可能是错误页或版权提示）`);
        }
        if (buf.length > MAX_FILE_BYTES) {
          throw new Error('音频文件超过 50MB 上限');
        }

        
        const head = buf.subarray(0, 64).toString('utf8').toLowerCase();
        if (head.includes('<html') || head.includes('<!doctype')) {
          throw new Error('返回的是网页而非音频文件');
        }

        return { buf, candidate };
      },
      { batchSize: 5, timeoutMs: 7000, quality: 'standard' }
    );
    item.logs = logs;

    if (!result) {
      throw new Error('10 个已验证插件与网易云 API 均未返回可用音频（可能版权受限或需要登录 Cookie）');
    }

    const { buf, candidate } = result;
    const ext = detectExt(candidate.url, '');
    const base = `${String(index + 1).padStart(3, '0')} - ${sanitizeName(item.title)} - ${sanitizeName(item.artist || '未知歌手', 40)}`;
    const filename = `${base}.${ext}`;
    fs.writeFileSync(path.join(jobDir(job.id), filename), buf);

    item.status = 'done';
    item.filename = filename;
    item.size = buf.length;
    item.channel = candidate.channel;
    item.plugin = candidate.plugin;
    item.message = `命中 ${candidate.plugin}`;
    job.done += 1;
  } catch (e) {
    item.status = 'failed';
    item.message = e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300);
    job.failed += 1;
  }

  saveJob(job);
}

async function runJob(jobId: string) {
  const job = getDownloadJob(jobId);
  if (!job) return;
  job.status = 'running';
  saveJob(job);

  for (let i = 0; i < job.items.length; i++) {
    await downloadOne(job, i, {
      id: job.items[i].songId,
      title: job.items[i].title,
      artist: job.items[i].artist,
      platform: job.items[i].platform,
      sourceId: job.items[i].sourceId,
    });
  }

  job.status = job.failed === 0 ? 'done' : job.done === 0 ? 'failed' : 'partial';
  saveJob(job);
  writeReport(job);
}

export function createDownloadJob(songs: SongForDownload[]): DownloadJob {
  cleanupOldJobs();
  const id = crypto.randomBytes(8).toString('hex');
  const now = new Date().toISOString();
  const job: DownloadJob = {
    id,
    createdAt: now,
    updatedAt: now,
    status: 'queued',
    total: songs.length,
    done: 0,
    failed: 0,
    folderName: `YZDG歌曲_${folderStamp()}`,
    items: songs.map((s) => ({
      songId: s.id,
      title: s.title,
      artist: s.artist || '',
      platform: s.platform,
      sourceId: s.sourceId,
      status: 'pending',
      logs: [],
    })),
  };
  fs.mkdirSync(jobDir(id), { recursive: true });
  saveJob(job);
  
  void runJob(id).catch((e) => {
    console.error('[download job failed]', e);
    const current = getDownloadJob(id);
    if (current) {
      current.status = 'failed';
      saveJob(current);
    }
  });
  return job;
}
