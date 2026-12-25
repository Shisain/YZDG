import { errorResponse, ok } from '@/lib/api';
import { logoutAccount } from '@/lib/accounts';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    await logoutAccount();
    return ok({ loggedOut: true });
  } catch (e) {
    return errorResponse(e);
  }
}
