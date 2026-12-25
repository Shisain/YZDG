import { prisma } from '@/lib/prisma';
import { requireAuthUser } from '@/lib/accounts';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAuthUser();
    const now = new Date();

    const songs = await prisma.song.findMany({
      where: {
        expiresAt: { gt: now },
        isActive: true,
        reviewStatus: 'approved',
      },
      include: {
        votes: {
          where: { expiresAt: { gt: now } },
          select: { id: true },
        },
      },
    });

    const items = songs
      .map((song) => ({
        id: song.id,
        title: song.title,
        artist: song.artist,
        platform: song.platform,
        coverUrl: song.coverUrl,
        voteCount: song.votes.length,
        createdAtMs: song.createdAt.getTime(),
      }))
      .sort((a, b) => {
        if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
        if (b.createdAtMs !== a.createdAtMs) return b.createdAtMs - a.createdAtMs;
        return a.title.localeCompare(b.title);
      })
      .slice(0, 15)
      .map(({ createdAtMs, ...rest }) => rest);

    return ok({ items });
  } catch (e) {
    return errorResponse(e);
  }
}