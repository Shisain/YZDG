import { prisma } from '@/lib/prisma';
import { requireAuthUser } from '@/lib/accounts';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { user } = await requireAuthUser();
    const now = new Date();

    const [songs, rejectedRows] = await Promise.all([
      prisma.song.findMany({
        where: {
          expiresAt: { gt: now },
          isActive: true,
          reviewStatus: 'approved',
        },
        include: {
          votes: {
            where: { expiresAt: { gt: now } },
            select: { userId: true },
          },
        },
      }),
      prisma.song.findMany({
        where: {
          expiresAt: { gt: now },
          isActive: true,
          reviewStatus: 'rejected',
        },
        select: {
          id: true,
          title: true,
          artist: true,
          reviewedAt: true,
        },
      }),
    ]);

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

    const rejectedSongs = rejectedRows
      .map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist ?? null,
        reviewedAt: s.reviewedAt ? s.reviewedAt.toISOString() : null,
      }))
      .sort((a, b) => (b.reviewedAt || '').localeCompare(a.reviewedAt || ''));

    return ok({ songs: mapped, rejectedSongs });
  } catch (e) {
    return errorResponse(e);
  }
}
