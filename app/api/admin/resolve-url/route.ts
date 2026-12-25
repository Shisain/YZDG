import { NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdminWithHuman } from '@/lib/admin';
import { resolveBilibiliUrl, resolveNeteaseUrl } from '@/lib/adapters';
import { BusinessError, errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  platform: z.enum(['netease', 'bilibili']),
  sourceId: z.string().trim().min(1).max(200),
});

export async function POST(req: NextRequest) {
  try {
    await requireAdminWithHuman(req, 2);

    const body = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);

    if (!parsed.success) {
      throw new BusinessError('参数错误：需要 platform 和 sourceId', 'INVALID_BODY', 400);
    }

    const { platform, sourceId } = parsed.data;

    const result =
      platform === 'netease'
        ? await resolveNeteaseUrl(sourceId)
        : await resolveBilibiliUrl(sourceId);

    return ok({ result });
  } catch (e) {
    return errorResponse(e);
  }
}