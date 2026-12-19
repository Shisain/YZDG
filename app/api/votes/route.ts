import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { ensureUser, getClientIp, hashRateKey } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { getCycleId, getExpiresAt } from '@/lib/cycle';
import { BusinessError, errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  songId: z.string().trim().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const user = await ensureUser();

    const rl = checkRateLimit(
      hashRateKey(user.id, getClientIp(req)),
      10,
      60_000
    );

    if (!rl.ok) {
      throw new BusinessError('操作过于频繁，请稍后再试', 'RATE_LIMIT', 429);
    }

    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);

    if (!parsed.success) {
      throw new BusinessError('参数错误：缺少 songId', 'INVALID_BODY', 400);
    }

    const now = new Date();
    const allowSelfVote = process.env.ALLOW_SELF_VOTE !== 'false';

    const vote = await prisma.$transaction(async (tx) => {
      const existingVote = await tx.vote.findFirst({
        where: {
          userId: user.id,
          expiresAt: { gt: now },
        },
      });

      if (existingVote) {
        throw new BusinessError(
          '本周期你已经投过票了',
          'ALREADY_VOTED',
          409
        );
      }

      const song = await tx.song.findUnique({
        where: { id: parsed.data.songId },
      });

      if (!song || !song.isActive || song.expiresAt <= now) {
        throw new BusinessError(
          '歌曲不存在或已过期',
          'SONG_NOT_FOUND',
          404
        );
      }

      if (!allowSelfVote && song.createdByUserId === user.id) {
        throw new BusinessError(
          '不允许投给自己发起的歌曲',
          'SELF_VOTE_FORBIDDEN',
          403
        );
      }

      const sameVote = await tx.vote.findFirst({
        where: {
          userId: user.id,
          songId: song.id,
          expiresAt: { gt: now },
        },
      });

      if (sameVote) {
        throw new BusinessError(
          '不能重复投同一首歌',
          'DUPLICATE_VOTE',
          409
        );
      }

      return tx.vote.create({
        data: {
          songId: song.id,
          userId: user.id,
          createdAt: now,
          expiresAt: getExpiresAt(now),
          cycleId: getCycleId(now),
        },
      });
    });

    return ok({ vote });
  } catch (e) {
    return errorResponse(e);
  }
}