import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminWithHuman } from '@/lib/admin';
import { BusinessError, errorResponse, ok } from '@/lib/api';
import { getBanInfo, getOrCreateAccount, isValidUsername } from '@/lib/accounts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireAdminWithHuman(req, 2);

    const q = (req.nextUrl.searchParams.get('q') || '').trim();
    const now = new Date();

    const where = q
      ? {
          username: {
            contains: q,
          },
        }
      : {};

    const [accounts, totalActivated, bannedCount, activeSessions] = await Promise.all([
      prisma.account.findMany({
        where,
        orderBy: [{ lastLoginAt: 'desc' }, { createdAt: 'desc' }],
        take: 200,
        include: {
          sessions: {
            where: { expiresAt: { gt: now } },
            select: { ip: true, lastSeenAt: true },
            orderBy: { lastSeenAt: 'desc' },
          },
        },
      }),
      prisma.account.count(),
      prisma.account.count({
        where: {
          OR: [
            { permanentBan: true },
            { bannedUntil: { gt: now } },
          ],
        },
      }),
      prisma.session.findMany({
        where: { expiresAt: { gt: now } },
        select: { ip: true, accountId: true },
      }),
    ]);

    return ok({
      totalPossible: 3 * 24 * 46,
      totalActivated,
      bannedCount,
      onlineSessions: activeSessions.length,
      accounts: accounts.map((a) => {
        const ban = getBanInfo(a, now);
        return {
          username: a.username,
          mustChangePwd: a.mustChangePwd,
          banned: ban.banned,
          permanentBan: ban.permanent,
          banDays: ban.banDays,
          daysLeft: ban.daysLeft,
          bannedUntil: ban.until,
          lastLoginAt: a.lastLoginAt?.toISOString() || null,
          createdAt: a.createdAt.toISOString(),
          activeSessions: a.sessions.length,
          lastLoginIp: a.sessions[0]?.ip || null,
        };
      }),
    });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdminWithHuman(req, 2);

    const body = await req.json().catch(() => null);
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const action = body?.action;

    if (!isValidUsername(username)) {
      throw new BusinessError('账号格式不正确', 'INVALID_ACCOUNT', 400);
    }
    if (action !== 'ban' && action !== 'unban') {
      throw new BusinessError('操作类型无效', 'INVALID_ACTION', 400);
    }

    const account = await getOrCreateAccount(username);
    const now = new Date();

    if (action === 'ban') {
      const permanent = Boolean(body.permanent);
      const days = Number(body.days);
      if (!permanent && (!Number.isInteger(days) || days < 1 || days > 3650)) {
        throw new BusinessError('封禁天数需为 1–3650 的整数，或选择永久封禁', 'INVALID_DAYS', 400);
      }
      await prisma.account.update({
        where: { id: account.id },
        data: {
          permanentBan: permanent,
          banDays: permanent ? null : days,
          bannedAt: now,
          bannedUntil: permanent ? null : new Date(now.getTime() + days * 86400000),
        },
      });
      
      await prisma.session.deleteMany({ where: { accountId: account.id } });
    } else {
      await prisma.account.update({
        where: { id: account.id },
        data: {
          permanentBan: false,
          banDays: null,
          bannedAt: null,
          bannedUntil: null,
        },
      });
    }

    const updated = await prisma.account.findUniqueOrThrow({ where: { id: account.id } });
    return ok({ username: updated.username, ban: getBanInfo(updated) });
  } catch (e) {
    return errorResponse(e);
  }
}
