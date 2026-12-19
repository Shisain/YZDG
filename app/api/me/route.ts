import { prisma } from '@/lib/prisma';
import { ensureUser } from '@/lib/auth';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await ensureUser();
    const now = new Date();

    const [createdSong, vote] = await Promise.all([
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
    ]);

    return ok({
      userId: user.id,
      hasCreated: Boolean(createdSong),
      hasVoted: Boolean(vote),
      createdSongId: createdSong?.id ?? null,
      votedSongId: vote?.songId ?? null,
    });
  } catch (e) {
    return errorResponse(e);
  }
}