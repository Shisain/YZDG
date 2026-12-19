import type { ResolveResult, SearchResult } from './types';
import { resolveMock, searchMock } from './mock';

const REAL = process.env.ADAPTER_MODE === 'real';
const UA = 'YanZhongDianGe/1.0 (internal karaoke voting)';

export async function searchNetease(keyword: string): Promise<SearchResult[]> {
  if (!REAL) return searchMock(keyword, 'netease');

  const base = process.env.NETEASE_API_BASE || 'https://music.163.com';
  const url = `${base}/api/search/get/web?csrf_token=&s=${encodeURIComponent(
    keyword
  )}&type=1&offset=0&total=true&limit=10`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Referer: 'https://music.163.com/',
    },
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`网易搜索 HTTP ${res.status}`);
  }

  const json = (await res.json()) as any;
  const songs = json?.result?.songs ?? [];

  return songs.slice(0, 10).map((s: any) => ({
    platform: 'netease' as const,
    sourceId: String(s.id),
    title: String(s.name || ''),
    artist: Array.isArray(s.artists)
      ? s.artists
          .map((a: any) => a.name)
          .filter(Boolean)
          .join(' / ')
      : null,
    coverUrl: s.album?.picUrl ?? null,
    sourceUrl: `https://music.163.com/#/song?id=${s.id}`,
  }));
}

export async function resolveNeteaseUrl(sourceId: string): Promise<ResolveResult> {
  if (!REAL) return resolveMock('netease', sourceId);

  const url = `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(
    sourceId
  )}.mp3`;

  return {
    url,
    format: 'mp3',
    expiresAt: null,
    source: 'netease',
    ytDlpCommand: `yt-dlp -o "%(title)s.%(ext)s" "${url}"`,
    note: '网易外链可能因版权/地区失效，请遵守平台规则。',
  };
}