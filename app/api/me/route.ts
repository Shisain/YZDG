import { prisma } from '@/lib/prisma';
import { requireAuthUser } from '@/lib/accounts';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { user, account } = await requireAuthUser();
    const now = new Date();

    const [createdSong, vote, rejectedMine, rejectedCountRows] = await Promise.all([
      prisma.song.findFirst({
        where: {
          createdByUserId: user.id,
          expiresAt: { gt: now },
        },
        select: { id: true },
      }),
      prisma.vote.findFirst({
        where: {
          userId: user.id,
          expiresAt: { gt: now },
        },
        select: { songId: true },
      }),
      prisma.song.findFirst({
        where: {
          createdByUserId: user.id,
          reviewStatus: 'rejected',
          expiresAt: { gt: now },
        },
      }),
      prisma.song.findMany({
        where: {
          createdByUserId: user.id,
          reviewStatus: 'rejected',
          expiresAt: { gt: now },
        },
        select: { id: true },
      }),
    ]);

    return ok({
      userId: user.id,
      username: account.username,
      mustChangePassword: account.mustChangePwd,
      hasCreated: Boolean(createdSong),
      hasVoted: Boolean(vote),
      createdSongId: createdSong?.id ?? null,
      votedSongId: vote?.songId ?? null,
      rejectedNotice: rejectedMine
        ? {
            songId: rejectedMine.id,
            title: rejectedMine.title,
            reviewedAt: rejectedMine.reviewedAt
              ? rejectedMine.reviewedAt.toISOString()
              : null,
          }
        : null,
      rejectedCount: rejectedCountRows.length,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
