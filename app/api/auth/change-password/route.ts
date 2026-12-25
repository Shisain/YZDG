import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { BusinessError, errorResponse, ok } from '@/lib/api';
import { getSessionAccount, hashPassword, verifyPassword } from '@/lib/accounts';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { account, session } = (await getSessionAccount()) || {};
    if (!account || !session) {
      throw new BusinessError('请先登录账号', 'LOGIN_REQUIRED', 401);
    }

    const body = await req.json().catch(() => null);
    const oldPassword = typeof body?.oldPassword === 'string' ? body.oldPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!oldPassword || !newPassword) {
      throw new BusinessError('请输入原密码和新密码', 'INVALID_BODY', 400);
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      throw new BusinessError('新密码长度需为 8–128 位', 'WEAK_PASSWORD', 400);
    }
    if (newPassword === account.username) {
      throw new BusinessError('新密码不能与账号名相同', 'WEAK_PASSWORD', 400);
    }
    if (newPassword === oldPassword) {
      throw new BusinessError('新密码不能与原密码相同', 'SAME_PASSWORD', 400);
    }
    if (!verifyPassword(oldPassword, account.passwordHash)) {
      throw new BusinessError('原密码错误', 'INVALID_CREDENTIALS', 401);
    }

    await prisma.account.update({
      where: { id: account.id },
      data: { passwordHash: hashPassword(newPassword), mustChangePwd: false },
    });

    
    await prisma.session.deleteMany({
      where: { accountId: account.id, id: { not: session.id } },
    });

    return ok({ changed: true });
  } catch (e) {
    return errorResponse(e);
  }
}
