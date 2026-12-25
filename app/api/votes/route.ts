import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getClientIp, hashRateKey } from '@/lib/auth';
import { requireAuthUser } from '@/lib/accounts';
import { checkRateLimit } from '@/lib/rate-limit';
import { getCycleId, getExpiresAt } from '@/lib/cycle';
import { BusinessError, errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  songId: z.string().trim().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const { user, ip } = await requireAuthUser(req);

    const rl = checkRateLimit(
      hashRateKey(user.id, ip || getClientIp(req)),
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

    
    const vote = await prisma.createVoteAtomic({
      userId: user.id,
      songId: parsed.data.songId,
      now,
      expiresAt: getExpiresAt(now),
      cycleId: getCycleId(now),
      allowSelfVote,
    });

    return ok({ vote });
  } catch (e) {
    return errorResponse(e);
  }
}