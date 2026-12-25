import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAdminWithHuman } from '@/lib/admin';
import { BusinessError, errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  songId: z.string().trim().min(1),
  status: z.enum(['approved', 'rejected']),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdminWithHuman(req);
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      throw new BusinessError('参数错误：需要 songId 与 status', 'INVALID_BODY', 400);
    }

    const updated = await prisma.song.updateReviewStatus(
      parsed.data.songId,
      parsed.data.status
    );
    if (!updated) {
      throw new BusinessError('歌曲不存在', 'SONG_NOT_FOUND', 404);
    }

    return ok({
      song: {
        id: updated.id,
        title: updated.title,
        reviewStatus: updated.reviewStatus,
        reviewedAt: updated.reviewedAt
          ? updated.reviewedAt.toISOString()
          : null,
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
