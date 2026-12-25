import { NextRequest } from 'next/server';
import { z } from 'zod';
import { getClientIp, hashRateKey } from '@/lib/auth';
import { requireAuthUser } from '@/lib/accounts';
import { checkRateLimit } from '@/lib/rate-limit';
import { searchAll } from '@/lib/adapters';
import { BusinessError, errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  q: z.string().trim().min(1, '请输入关键词').max(80),
});

export async function GET(req: NextRequest) {
  try {
    const { user, ip } = await requireAuthUser(req);

    const rl = checkRateLimit(
      hashRateKey(user.id, ip || getClientIp(req)),
      30,
      60_000
    );

    if (!rl.ok) {
      throw new BusinessError('搜索过于频繁，请稍后再试', 'RATE_LIMIT', 429);
    }

    const q = req.nextUrl.searchParams.get('q') ?? '';
    const parsed = querySchema.safeParse({ q });

    if (!parsed.success) {
      throw new BusinessError(
        parsed.error.issues[0]?.message || '关键词不合法',
        'INVALID_QUERY',
        400
      );
    }

    const results = await searchAll(parsed.data.q);
    return ok({ results });
  } catch (e) {
    return errorResponse(e);
  }
}