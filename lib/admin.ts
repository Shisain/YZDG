import crypto from 'crypto';
import { BusinessError } from './api';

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