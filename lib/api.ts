import { NextResponse } from 'next/server';

export class BusinessError extends Error {
  constructor(
    message: string,
    public code: string,
    public status = 400
  ) {
    super(message);
    this.name = 'BusinessError';
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(error: string, status = 400, code?: string) {
  return NextResponse.json({ ok: false, error, code }, { status });
}

export function errorResponse(e: unknown) {
  if (e instanceof BusinessError) {
    return fail(e.message, e.status, e.code);
  }

  if (
    e &&
    typeof e === 'object' &&
    'code' in e &&
    (e as { code?: string }).code === 'P2002'
  ) {
    return fail('数据冲突：本周期可能已操作过', 409, 'CONFLICT');
  }

  console.error(e);
  return fail('服务器内部错误', 500, 'INTERNAL');
}