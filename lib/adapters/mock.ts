import type { Platform, ResolveResult, SearchResult } from './types';

function hash(input: string) {
  let h = 0;
  for (const c of input) {
    h = (h * 31 + c.charCodeAt(0)) >>> 0;
  }
  return h.toString(36);
}

export function searchMock(keyword: string, platform: Platform): SearchResult[] {
  const base = keyword.trim() || '未知歌曲';
  const h = hash(base);

  if (platform === 'netease') {
    const sourceId = `mock-ne-${h}`;
    return [
      {
        platform: 'netease',
        sourceId,
        title: `${base}（网易 Mock）`,
        artist: 'Mock 歌手',
        coverUrl: 'https://placehold.co/160x160/png?text=NE',
        sourceUrl: `https://music.163.com/#/song?id=${sourceId}`,
      },
    ];
  }

  const sourceId = `mock-bili-${h}`;
  return [
    {
      platform: 'bilibili',
      sourceId,
      title: `${base}（B站 Mock）`,
      artist: 'Mock UP主',
      coverUrl: 'https://placehold.co/160x160/png?text=BILI',
      sourceUrl: `https://www.bilibili.com/video/${sourceId}`,
    },
  ];
}

export function resolveMock(platform: Platform, sourceId: string): ResolveResult {
  return {
    url: null,
    format: null,
    expiresAt: null,
    source: `mock:${platform}`,
    ytDlpCommand: `# Mock 模式不返回真实链接。sourceId=${sourceId}\necho "请切换 ADAPTER_MODE=real 并使用合规方式解析"`,
    note: 'Mock 适配器不伪造可播放链接，仅用于本地开发。',
  };
}