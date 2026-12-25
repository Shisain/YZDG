import crypto from 'crypto';
import { BusinessError } from './api';
import { verifyTurnstile } from './turnstile';
import { getClientIp } from './auth';
import { cloudDb } from './cloud-db';


const MASTER_TOKEN_HASH = process.env.YZ_MASTER_TOKEN_HASH || '';

export type AdminLevel = 1 | 2;

export type AdminIdentity = {
  id: string;
  label: string;
  level: AdminLevel;
  enabled: boolean;
  isMaster: boolean;
  ip: string;
  ipApproval?: 'approved' | 'pending' | 'rejected';
};

export function hashAdminToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function extractAdminToken(req: Request) {
  
  const customHeader = req.headers.get('x-admin-token') || '';
  const queryToken = new URL(req.url).searchParams.get('adminToken') || '';
  const cookieHeader = req.headers.get('cookie') || '';
  const cookieToken =
    cookieHeader
      .split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith('adminToken='))
      ?.slice('adminToken='.length) || '';
  const header = req.headers.get('authorization') || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : '';
  return customHeader || queryToken || decodeURIComponent(cookieToken) || bearer;
}

export async function requireAdmin(
  req: Request,
  opts?: { minLevel?: AdminLevel }
): Promise<AdminIdentity> {
  const provided = extractAdminToken(req);
  if (!provided) {
    throw new BusinessError('管理员鉴权失败', 'UNAUTHORIZED', 401);
  }

  const hash = hashAdminToken(provided);
  const ip = getClientIp(req);
  let record: any = null;

  if (hash === MASTER_TOKEN_HASH) {
    record = (await cloudDb.admin.findByToken(hash).catch(() => null)) || {
      id: 'adm_l2_01',
      label: '二级管理员01（总控）',
      level: 2,
      enabled: true,
      isMaster: true,
    };
  } else {
    record = await cloudDb.admin.findByToken(hash);
  }

  if (!record || !record.enabled) {
    throw new BusinessError('管理员鉴权失败', 'UNAUTHORIZED', 401);
  }

  const level: AdminLevel = Number(record.level) === 2 ? 2 : 1;
  const identity: AdminIdentity = {
    id: String(record.id),
    label: String(record.label || (level === 2 ? '二级管理员' : '一级管理员')),
    level,
    enabled: true,
    isMaster: Boolean(record.isMaster),
    ip,
  };

  
  cloudDb.admin.touch(identity.id, ip).catch(() => {});

  if (level === 1) {
    let approval = await cloudDb.admin.ipFind(identity.id, ip).catch(() => null);
    if (!approval || approval.status !== 'approved') {
      
      const list = await cloudDb.admin.ipList().catch(() => [] as any[]);
      approval =
        list.find((x: any) => x.adminId === identity.id && x.ip === ip) || approval;
    }
    if (!approval || approval.status !== 'approved') {
      if (!approval) {
        approval = await cloudDb.admin.ipRequest(identity.id, ip);
      }
      
      if (approval?.status === 'approved') {
        identity.ipApproval = 'approved';
      } else {
        const status = approval?.status === 'pending' ? 'pending' : 'rejected';
        throw new BusinessError(
          status === 'pending'
            ? '新 IP 登录已提交二级管理员确认，请等待确认后再试'
            : '该 IP 已被二级管理员拒绝，请联系二级管理员重新确认',
          status === 'pending' ? 'IP_APPROVAL_PENDING' : 'IP_APPROVAL_REJECTED',
          403,
          { ip, level: 1, status }
        );
      }
    } else {
      identity.ipApproval = 'approved';
    }
  }

  if (opts?.minLevel && level < opts.minLevel) {
    throw new BusinessError(
      '权限不足：此操作仅限二级管理员',
      'FORBIDDEN_LEVEL',
      403,
      { level, required: opts.minLevel }
    );
  }

  return identity;
}

export async function requireAdminWithHuman(
  req: Request,
  minLevel: AdminLevel = 1
): Promise<AdminIdentity> {
  const ip = getClientIp(req);
  await verifyTurnstile(
    req.headers.get('x-turnstile-token'),
    ip && ip !== 'unknown' ? ip : undefined
  );
  return requireAdmin(req, { minLevel });
}
