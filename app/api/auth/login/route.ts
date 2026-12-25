import { NextRequest } from 'next/server';
import { BusinessError, errorResponse, ok } from '@/lib/api';
import { getClientIp } from '@/lib/auth';
import {
  checkLoginFailureLimit,
  clearLoginFailures,
  getOrCreateAccount,
  getBanInfo,
  loginAccount,
  recordLoginFailure,
  verifyPassword,
} from '@/lib/accounts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!username || !password) {
      throw new BusinessError('请输入账号和密码', 'INVALID_BODY', 400);
    }

    const ip = getClientIp(req);
    checkLoginFailureLimit(ip, username);

    const account = await getOrCreateAccount(username);
    const ban = getBanInfo(account);
    if (ban.banned) {
      throw new BusinessError(
        ban.permanent
          ? `该账号已被永久封禁（已封禁 ${ban.daysLeft} 天），无法登录`
          : `该账号已被封禁，还剩 ${ban.daysLeft} 天，无法登录`,
        'ACCOUNT_BANNED',
        403,
        { ban }
      );
    }

    if (!verifyPassword(password, account.passwordHash)) {
      recordLoginFailure(ip, username);
      throw new BusinessError('账号或密码错误', 'INVALID_CREDENTIALS', 401);
    }

    await loginAccount(username, password, ip);
    clearLoginFailures(ip, username);

    return ok({
      username: account.username,
      mustChangePassword: account.mustChangePwd,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
