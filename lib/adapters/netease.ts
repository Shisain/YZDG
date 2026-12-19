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
  const songs = (json?.result?.songs ?? []).slice(0, 10) as any[];

  // 搜索接口只返回 picId，不返回 picUrl，需要再用详情接口批量换封面
  const covers = await fetchNeteaseCovers(
    songs.map((s) => String(s.id)),
    base
  );

  return songs.map((s: any) => ({
    platform: 'netease' as const,
    sourceId: String(s.id),
    title: String(s.name || ''),
    artist: Array.isArray(s.artists)
      ? s.artists
          .map((a: any) => a.name)
          .filter(Boolean)
          .join(' / ')
      : null,
    coverUrl: covers.get(String(s.id)) ?? null,
    sourceUrl: `https://music.163.com/#/song?id=${s.id}`,
  }));
}

async function fetchNeteaseCovers(ids: string[], base: string) {
  const covers = new Map<string, string>();
  if (ids.length === 0) return covers;

  try {
    const res = await fetch(
      `${base}/api/song/detail?ids=${encodeURIComponent(`[${ids.join(',')}]`)}`,
      {
        headers: {
          'User-Agent': UA,
          Referer: 'https://music.163.com/',
        },
        next: { revalidate: 60 },
      }
    );

    if (!res.ok) return covers;

    const json = (await res.json()) as any;

    for (const song of json?.songs ?? []) {
      const pic = song?.album?.picUrl;
      if (pic) {
        // 详情接口可能返回 http://，页面是 https 时会被浏览器拦截
        covers.set(String(song.id), String(pic).replace(/^http:/, 'https:'));
      }
    }
  } catch (error) {
    console.error('[netease cover failed]', error);
  }

  return covers;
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