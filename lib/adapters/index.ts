import { searchNetease, resolveNeteaseUrl } from './netease';
import { searchBilibili, resolveBilibiliUrl } from './bilibili';

export { resolveNeteaseUrl, resolveBilibiliUrl };

export async function searchAll(keyword: string) {
  const settled = await Promise.allSettled([
    searchNetease(keyword),
    searchBilibili(keyword),
  ]);

  const results = [];

  for (const item of settled) {
    if (item.status === 'fulfilled') {
      results.push(...item.value);
    } else {
      console.error('[search adapter failed]', item.reason);
    }
  }

  if (results.length === 0) {
    throw new Error('网易和 B 站搜索均不可用，请检查 ADAPTER_MODE 或网络');
  }

  return results;
}