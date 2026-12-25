import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk';
import { BusinessError } from './api';

const BUSINESS_STATUS: Record<string, number> = {
  ALREADY_CREATED: 409,
  DUPLICATE_SONG: 409,
  ALREADY_VOTED: 409,
  DUPLICATE_VOTE: 409,
  SONG_NOT_FOUND: 404,
  SELF_VOTE_FORBIDDEN: 403,
  SONG_NOT_APPROVED: 403,
};

const cloud = createWorkBuddyCloud({
  endpoint: process.env.WORKBUDDY_CLOUD_ENDPOINT || '',
  oauthRelayBaseUrl: process.env.WORKBUDDY_CLOUD_OAUTH_RELAY || '',
  publishableKey: process.env.WORKBUDDY_CLOUD_PUBLISHABLE_KEY || '',
});

const SECRET = process.env.YZ_CLOUD_RPC_SECRET || '';

const CAMEL_TO_SNAKE: Record<string, string> = {
  passwordHash: 'password_hash',
  mustChangePwd: 'must_change_pwd',
  bannedUntil: 'banned_until',
  bannedAt: 'banned_at',
  banDays: 'ban_days',
  permanentBan: 'permanent_ban',
  createdAt: 'created_at',
  lastUsedAt: 'last_used_at',
  requestedAt: 'requested_at',
  isMaster: 'is_master',
  adminId: 'admin_id',
  lastLoginAt: 'last_login_at',
  tokenHash: 'token_hash',
  accountId: 'account_id',
  lastSeenAt: 'last_seen_at',
  expiresAt: 'expires_at',
  deviceId: 'device_id',
  sourceId: 'source_id',
  coverUrl: 'cover_url',
  sourceUrl: 'source_url',
  createdByUserId: 'created_by_user_id',
  createdByIp: 'created_by_ip',
  createdByAccount: 'created_by_account',
  isActive: 'is_active',
  cycleId: 'cycle_id',
  normalizedTitle: 'normalized_title',
  songId: 'song_id',
  userId: 'user_id',
  reviewStatus: 'review_status',
  reviewedAt: 'reviewed_at',
};

const SNAKE_TO_CAMEL: Record<string, string> = Object.fromEntries(
  Object.entries(CAMEL_TO_SNAKE).map(([camel, snake]) => [snake, camel])
);

const DATE_FIELDS = new Set([
  'createdAt',
  'lastUsedAt',
  'requestedAt',
  'lastLoginAt',
  'bannedUntil',
  'bannedAt',
  'lastSeenAt',
  'expiresAt',
  'reviewedAt',
]);

function toCamel(row: any): any {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return row;
  const out: any = {};
  for (const [k, v] of Object.entries(row)) {
    const ck = SNAKE_TO_CAMEL[k] || k;
    out[ck] = DATE_FIELDS.has(ck) && v != null ? new Date(v as string) : v;
  }
  return out;
}


function jsonData(obj: any): any {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const out: any = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    out[k] = v instanceof Date ? v.toISOString() : v;
  }
  return out;
}

function toIso(value: any): string | null {
  if (value == null) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}


function mapWhere(where: any): any {
  if (!where) return {};
  const out: any = {};
  for (const [k, v] of Object.entries(where)) {
    if (v == null) continue;
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('gt' in v) out[`${k}Gt`] = toIso(v.gt);
      else if ('lte' in v) out[`${k}Lte`] = toIso(v.lte);
      else if ('in' in v) out.ids = v.in;
      else if ('not' in v) out[`${k}Not`] = v.not;
    } else {
      out[k] = v instanceof Date ? v.toISOString() : v;
    }
  }
  return out;
}

async function rpc(op: string, data: Record<string, any> = {}): Promise<any> {
  if (!SECRET || !process.env.WORKBUDDY_CLOUD_ENDPOINT || !process.env.WORKBUDDY_CLOUD_PUBLISHABLE_KEY) {
    throw new Error('云服务配置缺失，请检查服务端环境变量');
  }
  const rpcFn = cloud.database.rpc as unknown as (
    fn: string,
    args?: Record<string, any>
  ) => Promise<{ success?: boolean; data?: any; error?: any }>;
  const res = await rpcFn('yz_rpc', {
    p_secret: SECRET,
    p_op: op,
    p_data: JSON.parse(JSON.stringify(data)),
  });
  if (!res.success || res.error) {
    const msg = res.error?.message || '云服务调用失败';
    if (msg.includes('YZ_CLOUD_UNAUTHORIZED')) throw new Error('云服务访问密钥无效');
    throw new Error(`云服务异常：${msg}`);
  }
  return res.data;
}

export const cloudDb = {
  
  async createSongAtomic(input: {
    user: { id: string };
    account: { username: string };
    ip: string;
    platform: string;
    sourceId: string;
    title: string;
    artist?: string | null;
    coverUrl?: string | null;
    sourceUrl: string;
    now: Date;
    expiresAt: Date;
    cycleId: string;
    normalizedTitle: string;
  }) {
    const result = await rpc('create_song_atomic', {
      id: globalThis.globalThis.crypto.randomUUID(),
      userId: input.user.id,
      createdByUserId: input.user.id,
      createdByAccount: input.account.username,
      createdByIp: input.ip,
      platform: input.platform,
      sourceId: input.sourceId,
      title: input.title,
      artist: input.artist ?? null,
      coverUrl: input.coverUrl ?? null,
      sourceUrl: input.sourceUrl,
      now: toIso(input.now),
      expiresAt: toIso(input.expiresAt),
      cycleId: input.cycleId,
      normalizedTitle: input.normalizedTitle,
    });
    if (!result?.ok) {
      const code = result?.code || 'CLOUD_RPC_ERROR';
      throw new BusinessError(result?.message || '点歌失败', code, BUSINESS_STATUS[code] ?? 400);
    }
    return toCamel(result.song);
  },

  
  async createVoteAtomic(input: {
    userId: string;
    songId: string;
    now: Date;
    expiresAt: Date;
    cycleId: string;
    allowSelfVote: boolean;
  }) {
    const result = await rpc('create_vote_atomic', {
      id: globalThis.globalThis.crypto.randomUUID(),
      userId: input.userId,
      songId: input.songId,
      now: toIso(input.now),
      expiresAt: toIso(input.expiresAt),
      cycleId: input.cycleId,
      allowSelfVote: input.allowSelfVote,
    });
    if (!result?.ok) {
      const code = result?.code || 'CLOUD_RPC_ERROR';
      throw new BusinessError(result?.message || '投票失败', code, BUSINESS_STATUS[code] ?? 400);
    }
    return toCamel(result.vote);
  },

  account: {
    findUnique: async (args: any) => toCamel(await rpc('account_find_unique', { where: mapWhere(args?.where) })),
    findUniqueOrThrow: async (args: any) => toCamel(await rpc('account_find_unique_or_throw', { where: mapWhere(args?.where) })),
    create: async (args: any) =>
      toCamel(await rpc('account_create', { id: globalThis.globalThis.crypto.randomUUID(), ...jsonData(args.data) })),
    update: async (args: any) =>
      toCamel(await rpc('account_update', { id: args.where.id, data: jsonData(args.data) })),
    findMany: async (args: any) =>
      ((await rpc('account_find_many', {
        q: args?.where?.username?.contains || '',
        take: args?.take ?? 200,
      })) || []).map(toCamel),
    count: async (args?: any) =>
      Number(await rpc('account_count', { banned: Boolean(args?.where?.OR) })),
  },

  session: {
    findMany: async (args: any) =>
      ((await rpc('session_find_many', { where: mapWhere(args?.where) })) || []).map(toCamel),
    findUnique: async (args: any) => {
      const row = await rpc('session_find_unique', { where: mapWhere(args?.where) });
      if (!row) return null;
      return { ...toCamel(row), account: toCamel(row.account) };
    },
    create: async (args: any) =>
      toCamel(await rpc('session_create', { id: globalThis.globalThis.crypto.randomUUID(), ...jsonData(args.data) })),
    update: async (args: any) =>
      toCamel(await rpc('session_update', { id: args.where.id, data: jsonData(args.data) })),
    delete: async (args: any) => rpc('session_delete', { where: mapWhere(args?.where) }),
    deleteMany: async (args: any) =>
      ({ count: (await rpc('session_delete_many', { where: mapWhere(args?.where) }))?.count ?? 0 }),
  },

  user: {
    upsert: async (args: any) =>
      toCamel(await rpc('user_upsert', {
        where: mapWhere(args.where),
        update: jsonData(args.update || {}),
        create: { id: globalThis.globalThis.crypto.randomUUID(), ...jsonData(args.create || {}) },
      })),
  },

  song: {
    findMany: async (args: any) => {
      const rows = (await rpc('song_find_many', {
        where: mapWhere(args?.where),
        includeVotes: args?.include?.votes
          ? { expiresAtGt: toIso(args.include.votes.where?.expiresAt?.gt) }
          : null,
      })) || [];
      return rows.map((r: any) => ({
        ...toCamel(r),
        votes: (r.votes || []).map(toCamel),
      }));
    },
    findFirst: async (args: any) => toCamel(await rpc('song_find_first', { where: mapWhere(args?.where) })),
    findUnique: async (args: any) => toCamel(await rpc('song_find_unique', { where: mapWhere(args?.where) })),
    create: async (args: any) =>
      toCamel(await rpc('song_create', { id: globalThis.globalThis.crypto.randomUUID(), ...jsonData(args.data) })),
    deleteMany: async (args: any) =>
      ({ count: (await rpc('song_delete_many', { where: mapWhere(args?.where) }))?.count ?? 0 }),
    updateReviewStatus: async (id: string, status: 'approved' | 'rejected') =>
      toCamel(await rpc('song_update_review', { id, status })),
  },

  vote: {
    findFirst: async (args: any) => toCamel(await rpc('vote_find_first', { where: mapWhere(args?.where) })),
    create: async (args: any) =>
      toCamel(await rpc('vote_create', { id: globalThis.globalThis.crypto.randomUUID(), ...jsonData(args.data) })),
    deleteMany: async (args: any) =>
      ({ count: (await rpc('vote_delete_many', { where: mapWhere(args?.where) }))?.count ?? 0 }),
  },

  
  admin: {
    findByToken: async (tokenHash: string) =>
      toCamel(await rpc('admin_find_by_token', { tokenHash })),
    list: async () =>
      ((await rpc('admin_list')) || []).map((r: any) => ({
        ...toCamel(r),
        approvedIps: (r.approvedIps || []).map(toCamel),
      })),
    touch: async (id: string, ip: string) =>
      rpc('admin_touch', { id, ip }),
    create: async (data: { label: string; level: number; tokenHash: string }) =>
      toCamel(await rpc('admin_create', { id: globalThis.crypto.randomUUID(), ...jsonData(data) })),
    update: async (data: { id: string; label?: string; enabled?: boolean; tokenHash?: string }) =>
      toCamel(await rpc('admin_update', jsonData(data))),
    delete: async (id: string) => rpc('admin_delete', { id }),
    ipFind: async (adminId: string, ip: string) =>
      toCamel(await rpc('admin_ip_find', { adminId, ip })),
    ipRequest: async (adminId: string, ip: string) =>
      toCamel(await rpc('admin_ip_request', { id: globalThis.crypto.randomUUID(), adminId, ip })),
    ipList: async (status?: string) =>
      ((await rpc('admin_ip_list', { status: status || null })) || []).map(toCamel),
    ipDecide: async (id: string, status: 'approved' | 'rejected', reviewedBy: string) =>
      toCamel(await rpc('admin_ip_decide', { id, status, reviewedBy })),
    ipDelete: async (id: string) => rpc('admin_ip_delete', { id }),
  },

  
  $transaction: async (fn: (tx: any) => Promise<any>) => fn(cloudDb),
};
