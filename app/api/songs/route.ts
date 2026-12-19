import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { ensureUser, getClientIp, hashRateKey } from '@/lib/auth';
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
      throw new BusinessError(
        `参数错误：${parsed.error.issues[0]?.message || '无效请求体'}`,
        'INVALID_BODY',
        400
      );
    }

    const input = parsed.data;

    // 人机验证通过后才继续（未配置 Turnstile 时自动跳过）
    await verifyTurnstile(input.turnstileToken, getClientIp(req));

    const now = new Date();
    const expiresAt = getExpiresAt(now);
    const normalizedTitle = normalizeTitle(input.title);

    const song = await prisma.$transaction(async (tx) => {
      const alreadyCreated = await tx.song.findFirst({
        where: {
          createdByUserId: user.id,
          expiresAt: { gt: now },
        },
      });

      if (alreadyCreated) {
        throw new BusinessError(
          '本周期你已发起过点歌，请等待过期后再试',
          'ALREADY_CREATED',
          409
        );
      }

      const duplicate = await tx.song.findFirst({
        where: {
          expiresAt: { gt: now },
          OR: [
            {
              platform: input.platform,
              sourceId: input.sourceId,
            },
            {
              normalizedTitle,
            },
          ],
        },
      });

      if (duplicate) {
        throw new BusinessError(
          '这首歌在 30 天内已存在，不能重复发起',
          'DUPLICATE_SONG',
          409
        );
      }

      return tx.song.create({
        data: {
          platform: input.platform,
          sourceId: input.sourceId,
          title: input.title,
          artist: input.artist ?? null,
          coverUrl: input.coverUrl ?? null,
          sourceUrl: input.sourceUrl,
          createdByUserId: user.id,
          createdAt: now,
          expiresAt,
          cycleId: getCycleId(now),
          normalizedTitle,
          isActive: true,
        },
      });
    });

    return ok({ song });
  } catch (e) {
    return errorResponse(e);
  }
}