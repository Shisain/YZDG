import crypto from 'crypto';
import { BusinessError } from './api';
import { verifyTurnstile } from './turnstile';

export function requireAdmin(req: Request) {
  const expected = process.env.ADMIN_TOKEN;
  if (!expected) {
    throw new BusinessError('服务端未配置 ADMIN_TOKEN', 'ADMIN_NOT_CONFIGURED', 500);
  }

  const header = req.headers.get('authorization') || '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : '';

  const a = Buffer.from(expected);
  const b = Buffer.from(provided);

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new BusinessError('管理员鉴权失败', 'UNAUTHORIZED', 401);
  }
}

/**
 * 管理端操作的双重校验：Bearer Token + 人机验证。
 * 前端通过 x-turnstile-token 请求头传递 Turnstile token。
 */
export async function requireAdminWithHuman(req: Request) {
  requireAdmin(req);

  const forwarded = req.headers.get('x-forwarded-for') || '';
  const ip = forwarded.split(',')[0]?.trim() || req.headers.get('x-real-ip') || undefined;

  await verifyTurnstile(req.headers.get('x-turnstile-token'), ip);
}