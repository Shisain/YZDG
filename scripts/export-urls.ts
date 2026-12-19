import { writeFileSync } from 'fs';
import path from 'path';
import { prisma } from '../lib/prisma';

/**
 * 把点歌记录里的来源 URL 导出成 TXT（每行一条，方便直接喂给 yt-dlp -a）。
 *
 * 用法：
 *   npm run export:urls                 # 只导出未过期且启用的歌曲，默认写到 ./点歌链接.txt
 *   npm run export:urls -- --all        # 包含已过期/已停用的歌曲
 *   npm run export:urls -- ./list.txt   # 指定输出文件
 */
async function main() {
  const args = process.argv.slice(2);
  const includeAll = args.includes('--all');
  const outArg = args.find((arg) => arg.endsWith('.txt'));
  const outPath = outArg
    ? path.resolve(process.cwd(), outArg)
    : path.join(process.cwd(), '点歌链接.txt');

  const now = new Date();
  const songs = await prisma.song.findMany({
    where: includeAll ? {} : { isActive: true, expiresAt: { gt: now } },
    orderBy: { createdAt: 'asc' },
    select: { sourceUrl: true },
  });

  const urls = [
    ...new Set(
      songs
        .map((song) => song.sourceUrl.trim())
        .filter((url) => url.length > 0)
    ),
  ];

  writeFileSync(outPath, urls.length ? `${urls.join('\n')}\n` : '', 'utf8');

  console.log(
    `[export] ${urls.length} 条 URL -> ${outPath}${includeAll ? '（含过期）' : ''}`
  );
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error('[export] failed', error);
  await prisma.$disconnect();
  process.exit(1);
});
