import { prisma } from '@/lib/prisma';
import { requireAuthUser } from '@/lib/accounts';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { user } = await requireAuthUser();
    const now = new Date();
    const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const rows = await prisma.song.findMany({
      where: { expiresAt: { gt: since } },
      include: { votes: { where: { expiresAt: { gt: since } } } },
    });

    const created = rows
      .filter((s) => s.createdByUserId === user.id && new Date(s.createdAt) >= since)
      .map((s) => ({
        id: s.id,
        title: s.title,
        artist: s.artist ?? null,
        reviewStatus: s.reviewStatus ?? 'pending',
        createdAt: new Date(s.createdAt).toISOString(),
        expiresAt: new Date(s.expiresAt).toISOString(),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const voted = rows
      .flatMap((s) =>
        s.votes
          .filter((v) => v.userId === user.id)
          .map((v) => ({
            songId: s.id,
            title: s.title,
            artist: s.artist ?? null,
            votedAt: new Date(v.createdAt).toISOString(),
            expiresAt: new Date(s.expiresAt).toISOString(),
          }))
      )
      .sort((a, b) => b.votedAt.localeCompare(a.votedAt));

    return ok({ created, voted, since: since.toISOString() });
  } catch (e) {
    return errorResponse(e);
  }
}
