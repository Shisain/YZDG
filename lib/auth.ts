import { cookies } from 'next/headers';
import crypto from 'crypto';
import { prisma } from './prisma';

const COOKIE_NAME = 'yz_uid';

function isSecureCookieEnabled() {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

export async function ensureUser() {
  const store = cookies();
  let deviceId = store.get(COOKIE_NAME)?.value;

  if (!deviceId) {
    deviceId = crypto.randomUUID();
    store.set(COOKIE_NAME, deviceId, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecureCookieEnabled(),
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

function isPrivateIp(ip: string) {
  if (ip === 'unknown' || !ip) return true;
  if (ip.startsWith('10.') || ip.startsWith('127.') || ip.startsWith('192.168.') || ip.startsWith('169.254.') || ip.startsWith('0.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (/^::1$|^fc|^fd|^fe80/i.test(ip)) return true;
  return false;
}

export function getClientIp(req: Request) {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!isPrivateIp(parts[i])) return parts[i];
    }
    if (parts.length > 0) return parts[parts.length - 1];
  }
  const real = req.headers.get('x-real-ip');
  if (real && !isPrivateIp(real)) return real;
  return 'unknown';
}

export function hashRateKey(userId: string, ip: string) {
  return crypto
    .createHash('sha256')
    .update(`${userId}:${ip}:${process.env.IP_HASH_SALT || 'dev-salt'}`)
    .digest('hex');
}