import { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { cleanupExpired } from '@/lib/cleanup';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    requireAdmin(req);
    const result = await cleanupExpired();
    return ok(result);
  } catch (e) {
    return errorResponse(e);
  }
}