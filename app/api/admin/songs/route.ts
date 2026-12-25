import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminWithHuman } from '@/lib/admin';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireAdminWithHuman(req);

    const now = new Date();

    const songs = await prisma.song.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        votes: {
          where: { expiresAt: { gt: now } },
          select: { id: true, userId: true, createdAt: true },
        },
      },
    });

    return ok({
      songs: songs.map((song) => ({
        id: song.id,
        platform: song.platform,
        sourceId: song.sourceId,
        title: song.title,
        artist: song.artist,
        coverUrl: song.coverUrl,
        sourceUrl: song.sourceUrl,
        createdByUserId: song.createdByUserId,
        createdByAccount: song.createdByAccount,
        createdByIp: song.createdByIp,
        createdAt: song.createdAt.toISOString(),
        expiresAt: song.expiresAt.toISOString(),
        isExpired: song.expiresAt <= now,
        isActive: song.isActive,
        reviewStatus: song.reviewStatus || 'pending',
        reviewedAt: song.reviewedAt ? song.reviewedAt.toISOString() : null,
        voteCount: song.votes.length,
      })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}