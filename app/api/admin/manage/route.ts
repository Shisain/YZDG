import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { z } from 'zod';
import { hashAdminToken, requireAdminWithHuman } from '@/lib/admin';
import { cloudDb } from '@/lib/cloud-db';
import { BusinessError, errorResponse, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

const createSchema = z.object({
  action: z.literal('create'),
  label: z.string().trim().min(1).max(40),
  level: z.union([z.literal(1), z.literal(2)]),
});

const rotateSchema = z.object({
  action: z.literal('rotate'),
  id: z.string().trim().min(1),
});

const updateSchema = z.object({
  action: z.literal('update'),
  id: z.string().trim().min(1),
  label: z.string().trim().min(1).max(40).optional(),
  enabled: z.boolean().optional(),
});

const deleteSchema = z.object({
  action: z.literal('delete'),
  id: z.string().trim().min(1),
});

const decideIpSchema = z.object({
  action: z.literal('decideIp'),
  id: z.string().trim().min(1),
  status: z.enum(['approved', 'rejected']),
});

const deleteIpSchema = z.object({
  action: z.literal('deleteIp'),
  id: z.string().trim().min(1),
});

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

export async function GET(req: NextRequest) {
  try {
    const identity = await requireAdminWithHuman(req, 2);
    const [admins, ipApprovals] = await Promise.all([
      cloudDb.admin.list(),
      cloudDb.admin.ipList(),
    ]);
    return ok({ admins, ipApprovals, operator: identity.label });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const identity = await requireAdminWithHuman(req, 2);
    const body = await req.json().catch(() => null);
    const action = body?.action;

    if (action === 'create') {
      const parsed = createSchema.safeParse(body);
      if (!parsed.success) {
        throw new BusinessError('请填写管理员名称与层级', 'INVALID_BODY', 400);
      }
      const token = newToken();
      const admin = await cloudDb.admin.create({
        label: parsed.data.label,
        level: parsed.data.level,
        tokenHash: hashAdminToken(token),
      });
      return ok({ admin, token });
    }

    if (action === 'rotate') {
      const parsed = rotateSchema.safeParse(body);
      if (!parsed.success) throw new BusinessError('参数错误', 'INVALID_BODY', 400);
      const token = newToken();
      const admin = await cloudDb.admin.update({
        id: parsed.data.id,
        tokenHash: hashAdminToken(token),
      });
      if (!admin) throw new BusinessError('主二级管理员 Token 不可重置', 'FORBIDDEN', 403);
      
      if (admin.level === 1) {
        const approvals = await cloudDb.admin.ipList();
        for (const item of approvals) {
          if (item.adminId === admin.id) {
            await cloudDb.admin.ipDelete(item.id);
          }
        }
      }
      return ok({ admin, token });
    }

    if (action === 'update') {
      const parsed = updateSchema.safeParse(body);
      if (!parsed.success) throw new BusinessError('参数错误', 'INVALID_BODY', 400);
      const admin = await cloudDb.admin.update({
        id: parsed.data.id,
        label: parsed.data.label,
        enabled: parsed.data.enabled,
      });
      if (!admin) throw new BusinessError('主二级管理员不可禁用或改名', 'FORBIDDEN', 403);
      if (admin.enabled === false && admin.level === 2) {
        const admins = await cloudDb.admin.list();
        const usable = admins.filter((a: any) => a.level === 2 && a.enabled);
        if (usable.length < 1) {
          await cloudDb.admin.update({ id: admin.id, enabled: true });
          throw new BusinessError('至少需要保留一个可用的二级管理员', 'FORBIDDEN', 403);
        }
      }
      return ok({ admin });
    }

    if (action === 'delete') {
      const parsed = deleteSchema.safeParse(body);
      if (!parsed.success) throw new BusinessError('参数错误', 'INVALID_BODY', 400);
      const result = await cloudDb.admin.delete(parsed.data.id);
      if (!result?.ok) {
        throw new BusinessError(result?.message || '删除失败', 'FORBIDDEN', 403);
      }
      return ok({ deleted: true });
    }

    if (action === 'decideIp') {
      const parsed = decideIpSchema.safeParse(body);
      if (!parsed.success) throw new BusinessError('参数错误', 'INVALID_BODY', 400);
      const row = await cloudDb.admin.ipDecide(
        parsed.data.id,
        parsed.data.status,
        identity.label
      );
      if (!row) throw new BusinessError('申请不存在或已处理', 'NOT_FOUND', 404);
      return ok({ approval: row });
    }

    if (action === 'deleteIp') {
      const parsed = deleteIpSchema.safeParse(body);
      if (!parsed.success) throw new BusinessError('参数错误', 'INVALID_BODY', 400);
      await cloudDb.admin.ipDelete(parsed.data.id);
      return ok({ deleted: true });
    }

    throw new BusinessError('未知操作', 'INVALID_ACTION', 400);
  } catch (e) {
    return errorResponse(e);
  }
}
