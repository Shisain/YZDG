import { cookies } from 'next/headers';
import crypto from 'crypto';
import { prisma } from './prisma';

const COOKIE_NAME = 'yz_uid';

export async function ensureUser() {
  const store = cookies();
  let deviceId = store.get(COOKIE_NAME)?.value;

  if (!deviceId) {
    deviceId = crypto.randomUUID();
    store.set(COOKIE_NAME, deviceId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });
  }

  const now = new Date();

  return prisma.user.upsert({
    where: { deviceId },
    update: { lastSeenAt: now },
    create: { deviceId, lastSeenAt: now },
  });
}

export function getClientIp(req: Request) {
  const forwarded = req.headers.get('x-forwarded-for');
  const ip =
    forwarded?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    'unknown';
  return ip;
}

export function hashRateKey(userId: string, ip: string) {
  return crypto
    .createHash('sha256')
    .update(`${userId}:${ip}:${process.env.IP_HASH_SALT || 'dev-salt'}`)
    .digest('hex');
}