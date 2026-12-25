import { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';


export async function GET(req: NextRequest) {
  try {
    const identity = await requireAdmin(req);
    return ok({ identity });
  } catch (e) {
    return errorResponse(e);
  }
}
