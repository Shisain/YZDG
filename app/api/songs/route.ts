import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getClientIp, hashRateKey } from '@/lib/auth';
import { requireAuthUser } from '@/lib/accounts';
import { checkRateLimit } from '@/lib/rate-limit';
import { getCycleId, getExpiresAt } from '@/lib/cycle';
import { normalizeTitle } from '@/lib/normalize';
import { BusinessError, errorResponse, ok } from '@/lib/api';
import { verifyTurnstile } from '@/lib/turnstile';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  platform: z.enum(['netease', 'bilibili']),
  sourceId: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(300),
  artist: z.string().trim().max(200).nullish(),
  coverUrl: z.string().trim().url().nullish(),
  sourceUrl: z.string().trim().url(),
  turnstileToken: z.string().trim().max(4096).nullish(),
});

export async function POST(req: NextRequest) {
  try {
    const { user, account, ip } = await requireAuthUser(req);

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
      throw new BusinessError(
        `参数错误：${parsed.error.issues[0]?.message || '无效请求体'}`,
        'INVALID_BODY',
        400
      );
    }

    const input = parsed.data;

    
    await verifyTurnstile(input.turnstileToken, ip || getClientIp(req));

    const now = new Date();
    const expiresAt = getExpiresAt(now);
    const normalizedTitle = normalizeTitle(input.title);

    
    const song = await prisma.createSongAtomic({
      user,
      account,
      ip: ip || getClientIp(req),
      platform: input.platform,
      sourceId: input.sourceId,
      title: input.title,
      artist: input.artist ?? null,
      coverUrl: input.coverUrl ?? null,
      sourceUrl: input.sourceUrl,
      now,
      expiresAt,
      cycleId: getCycleId(now),
      normalizedTitle,
    });

    return ok({ song });
  } catch (e) {
    return errorResponse(e);
  }
}