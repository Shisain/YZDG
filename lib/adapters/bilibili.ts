import type { ResolveResult, SearchResult } from './types';
import { resolveMock, searchMock } from './mock';

const REAL = process.env.ADAPTER_MODE === 'real';
const UA = 'YanZhongDianGe/1.0 (internal karaoke voting)';

function cleanTitle(title: string) {
  return title
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim();
}

function fixPic(pic: string | null) {
  if (!pic) return null;
  const url = pic.startsWith('//') ? `https:${pic}` : pic;
  // 接口可能返回 http://，页面为 https 时会被浏览器当作混合内容拦截
  return url.replace(/^http:/, 'https:');
}

export async function searchBilibili(keyword: string): Promise<SearchResult[]> {
  if (!REAL) return searchMock(keyword, 'bilibili');

  const base = process.env.BILIBILI_API_BASE || 'https://api.bilibili.com';
  const url = `${base}/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(
    keyword
  )}&page=1`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Referer: 'https://www.bilibili.com/',
    },
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`B站搜索 HTTP ${res.status}`);
  }

  const json = (await res.json()) as any;
  const list = json?.data?.result ?? [];

  return list
    .slice(0, 10)
    .filter((v: any) => v.bvid)
    .map((v: any) => ({
      platform: 'bilibili' as const,
      sourceId: String(v.bvid),
      title: cleanTitle(String(v.title || '')),
      artist: v.author ? String(v.author) : null,
      coverUrl: fixPic(v.pic ?? null),
      sourceUrl: `https://www.bilibili.com/video/${v.bvid}`,
    }));
}

export async function resolveBilibiliUrl(sourceId: string): Promise<ResolveResult> {
  if (!REAL) return resolveMock('bilibili', sourceId);

  const pageUrl = `https://www.bilibili.com/video/${encodeURIComponent(sourceId)}`;
  const ytDlpCommand = `yt-dlp -o "%(title)s.%(ext)s" "${pageUrl}"`;

  try {
    const base = process.env.BILIBILI_API_BASE || 'https://api.bilibili.com';

    const viewRes = await fetch(
      `${base}/x/web-interface/view?bvid=${encodeURIComponent(sourceId)}`,
      {
        headers: {
          'User-Agent': UA,
          Referer: 'https://www.bilibili.com/',
        },
        cache: 'no-store',
      }
    );

    if (!viewRes.ok) throw new Error(`view HTTP ${viewRes.status}`);
    const view = (await viewRes.json()) as any;
    const cid = view?.data?.cid;
    if (!cid) throw new Error('未找到 cid');

    const playRes = await fetch(
      `${base}/x/player/playurl?bvid=${encodeURIComponent(
        sourceId
      )}&cid=${cid}&fnval=16&fourk=1`,
      {
        headers: {
          'User-Agent': UA,
          Referer: pageUrl,
        },
        cache: 'no-store',
      }
    );

    if (!playRes.ok) throw new Error(`playurl HTTP ${playRes.status}`);
    const play = (await playRes.json()) as any;

    const dash = play?.data?.dash;
    const audioUrl =
      dash?.audio?.[0]?.baseUrl || dash?.audio?.[0]?.base_url || null;
    const videoUrl =
      dash?.video?.[0]?.baseUrl || dash?.video?.[0]?.base_url || null;
    const durl = play?.data?.durl?.[0]?.url || null;
    const url = audioUrl || videoUrl || durl;

    if (!url) throw new Error('未返回公开流地址');

    return {
      url,
      format: audioUrl ? 'm4a' : 'mp4',
      expiresAt: null,
      source: 'bilibili',
      ytDlpCommand,
      note: '公开流地址可能短时有效；请遵守平台规则。',
    };
  } catch (e) {
    return {
      url: pageUrl,
      format: 'page',
      expiresAt: null,
      source: 'bilibili',
      ytDlpCommand,
      note: `未能解析公开流地址，返回页面链接。${
        e instanceof Error ? e.message : ''
      }`,
    };
  }
}