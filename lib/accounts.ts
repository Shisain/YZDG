import crypto from 'crypto';
import { cookies } from 'next/headers';
import { prisma } from './prisma';
import { BusinessError } from './api';

const SESSION_COOKIE = 'yz_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; 
const MAX_ACCOUNTS_PER_IP = 3;
const SCRYPT_N = 8192;

const CLASS_RANGE_BY_YEAR: Record<string, readonly [number, number]> = {
  '24': [31, 38],
  '25': [21, 28],
  '26': [11, 18],
};
const LOGIN_FAIL_WINDOW_MS = 5 * 60 * 1000;
const LOGIN_FAIL_MAX = 6;

const loginFailures = new Map<string, number[]>();

export function isValidUsername(username: string): boolean {
  if (!/^\d{6}$/.test(username)) return false;
  const range = CLASS_RANGE_BY_YEAR[username.slice(0, 2)];
  if (!range) return false;
  const classNo = Number(username.slice(2, 4));
  const seat = Number(username.slice(4, 6));
  return classNo >= range[0] && classNo <= range[1] && seat >= 1 && seat <= 46;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 32, { N: SCRYPT_N, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'hex');
  const expected = Buffer.from(parts[2], 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length, {
    N: SCRYPT_N,
    r: 8,
    p: 1,
  });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export async function getOrCreateAccount(username: string) {
  if (!isValidUsername(username)) {
    throw new BusinessError('账号格式不正确', 'INVALID_ACCOUNT', 400);
  }
  const existing = await prisma.account.findUnique({ where: { username } });
  if (existing) return existing;
  try {
    return await prisma.account.create({
      data: { username, passwordHash: hashPassword(username) },
    });
  } catch (e) {
    
    const raced = await prisma.account.findUnique({ where: { username } });
    if (raced) return raced;
    throw e;
  }
}

export type BanInfo = {
  banned: boolean;
  permanent: boolean;
  daysLeft: number;
  banDays: number | null;
  until: string | null;
};

export function getBanInfo(
  account: {
    bannedUntil: Date | null;
    permanentBan: boolean;
    banDays: number | null;
    bannedAt?: Date | null;
  },
  now = new Date()
): BanInfo {
  if (account.permanentBan) {
    const daysLeft = account.bannedAt
      ? Math.max(1, Math.ceil((now.getTime() - account.bannedAt.getTime()) / 86400000))
      : 1;
    return { banned: true, permanent: true, daysLeft, banDays: null, until: null };
  }
  if (account.bannedUntil && account.bannedUntil > now) {
    const daysLeft = Math.max(
      1,
      Math.ceil((account.bannedUntil.getTime() - now.getTime()) / 86400000)
    );
    return {
      banned: true,
      permanent: false,
      daysLeft,
      banDays: account.banDays,
      until: account.bannedUntil.toISOString(),
    };
  }
  return { banned: false, permanent: false, daysLeft: 0, banDays: null, until: null };
}

function isSecureCookieEnabled() {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

export function setSessionCookie(token: string, _expiresAt?: Date) {
  cookies().set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookieEnabled(),
    path: '/',
  });
}

export function clearSessionCookie() {
  cookies().set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookieEnabled(),
    path: '/',
    maxAge: 0,
  });
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}


export async function loginAccount(username: string, password: string, ip: string) {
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
    throw new BusinessError('账号或密码错误', 'INVALID_CREDENTIALS', 401);
  }

  const now = new Date();
  const existingIps = await prisma.session.findMany({
    where: { ip, expiresAt: { gt: now } },
    select: { accountId: true },
    distinct: ['accountId'],
  });
  const distinctAccounts = new Set(existingIps.map((s) => s.accountId));
  distinctAccounts.delete(account.id);
  if (distinctAccounts.size >= MAX_ACCOUNTS_PER_IP) {
    throw new BusinessError(
      `同一 IP 最多登录 ${MAX_ACCOUNTS_PER_IP} 个账号，当前已满，请稍后或更换网络`,
      'IP_ACCOUNT_LIMIT',
      403
    );
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  
  await prisma.session.deleteMany({ where: { accountId: account.id, ip } });
  await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      accountId: account.id,
      ip,
      expiresAt,
    },
  });
  await prisma.account.update({
    where: { id: account.id },
    data: { lastLoginAt: now },
  });
  setSessionCookie(token, expiresAt);

  return { account, ban };
}

export async function getSessionAccount() {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { account: true },
  });
  if (!session) return null;
  const now = new Date();
  if (session.expiresAt <= now) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  const ban = getBanInfo(session.account, now);
  if (ban.banned) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return { account: session.account, session, ban };
}

export async function requireSessionAccount() {
  const result = await getSessionAccount();
  if (!result) {
    throw new BusinessError('请先登录账号', 'LOGIN_REQUIRED', 401);
  }
  return result;
}


export async function requireAuthUser(_req?: Request) {
  const { account, session } = await requireSessionAccount();
  if (account.mustChangePwd) {
    throw new BusinessError('首次登录请先修改密码', 'MUST_CHANGE_PASSWORD', 403);
  }
  const now = new Date();

  const user = await prisma.user.upsert({
    where: { accountId: account.id },
    update: { lastSeenAt: now },
    create: { deviceId: `acc_${account.id}`, accountId: account.id, lastSeenAt: now },
  });
  await prisma.session.update({
    where: { id: session.id },
    data: { lastSeenAt: now },
  });

  return { user, account, ip: session.ip };
}

export async function logoutAccount() {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
  clearSessionCookie();
}

export function checkLoginFailureLimit(ip: string, username: string) {
  const now = Date.now();
  const keys = [`login:${ip}:${username}`, `login-ip:${ip}`];
  const limits = [LOGIN_FAIL_MAX, LOGIN_FAIL_MAX * 4];
  for (let i = 0; i < keys.length; i++) {
    const recent = (loginFailures.get(keys[i]) || []).filter(
      (t) => now - t < LOGIN_FAIL_WINDOW_MS
    );
    loginFailures.set(keys[i], recent);
    if (recent.length >= limits[i]) {
      throw new BusinessError('登录尝试过于频繁，请 5 分钟后再试', 'LOGIN_RATE_LIMIT', 429);
    }
  }
}

export function recordLoginFailure(ip: string, username: string) {
  const now = Date.now();
  for (const key of [`login:${ip}:${username}`, `login-ip:${ip}`]) {
    const recent = (loginFailures.get(key) || []).filter(
      (t) => now - t < LOGIN_FAIL_WINDOW_MS
    );
    recent.push(now);
    loginFailures.set(key, recent);
  }
}

export function clearLoginFailures(ip: string, username: string) {
  loginFailures.delete(`login:${ip}:${username}`);
}
