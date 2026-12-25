import { errorResponse, ok } from '@/lib/api';
import { getBanInfo, getSessionAccount } from '@/lib/accounts';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const result = await getSessionAccount();
    if (!result) {
      return ok({ loggedIn: false, account: null, mustChangePassword: false });
    }
    return ok({
      loggedIn: true,
      account: {
        username: result.account.username,
        mustChangePassword: result.account.mustChangePwd,
      },
      ban: getBanInfo(result.account),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
