import { NextRequest } from 'next/server';
import { requireAdminWithHuman } from '@/lib/admin';
import { cleanupRejected } from '@/lib/cleanup';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    await requireAdminWithHuman(req, 2);
    const result = await cleanupRejected();
    return ok(result);
  } catch (e) {
    return errorResponse(e);
  }
}
