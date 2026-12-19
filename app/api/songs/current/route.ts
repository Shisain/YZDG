import { prisma } from '@/lib/prisma';
import { ensureUser } from '@/lib/auth';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await ensureUser();
    const now = new Date();

    const songs = await prisma.song.findMany({
      where: {
        expiresAt: { gt: now },
        isActive: true,
      },
      include: {
        votes: {
          where: { expiresAt: { gt: now } },
          select: { userId: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const mapped = songs
      .map((song) => ({
        id: song.id,
        platform: song.platform,
        sourceId: song.sourceId,
        title: song.title,
        artist: song.artist,
        coverUrl: song.coverUrl,
        sourceUrl: song.sourceUrl,
        createdAt: song.createdAt.toISOString(),
        expiresAt: song.expiresAt.toISOString(),
        voteCount: song.votes.length,
        votedByMe: song.votes.some((v) => v.userId === user.id),
        createdByMe: song.createdByUserId === user.id,
      }))
      .sort((a, b) => {
        if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
        return b.createdAt.localeCompare(a.createdAt) || a.title.localeCompare(b.title);
      });

    return ok({ songs: mapped });
  } catch (e) {
    return errorResponse(e);
  }
}