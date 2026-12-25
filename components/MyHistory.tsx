export type HistoryCreated = {
  id: string;
  title: string;
  artist?: string | null;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  expiresAt: string;
};

export type HistoryVoted = {
  songId: string;
  title: string;
  artist?: string | null;
  votedAt: string;
  expiresAt: string;
};

const STATUS_LABEL: Record<string, string> = {
  pending: '待审核',
  approved: '已通过',
  rejected: '未通过',
};

const STATUS_CLASS: Record<string, string> = {
  pending: 'border-amber-200 bg-amber-50 text-amber-700',
  approved: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  rejected: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function MyHistory({
  created,
  voted,
}: {
  created: HistoryCreated[];
  voted: HistoryVoted[];
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">我的 30 天记忆</h2>
        <span className="text-xs text-slate-500">记录最近 30 天点过与投过的歌</span>
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <h3 className="text-sm font-semibold text-slate-700">我发起的点歌</h3>
          {created.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">最近 30 天还没有发起过点歌。</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {created.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-slate-900">{item.title}</div>
                    {item.artist && (
                      <div className="truncate text-xs text-slate-500">{item.artist}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs ${
                        STATUS_CLASS[item.reviewStatus] || STATUS_CLASS.pending
                      }`}
                    >
                      {STATUS_LABEL[item.reviewStatus] || '待审核'}
                    </span>
                    <span className="text-xs text-slate-500">{formatTime(item.createdAt)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <h3 className="text-sm font-semibold text-slate-700">我投过的歌</h3>
          {voted.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">最近 30 天还没有投过票。</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {voted.map((item) => (
                <li
                  key={`${item.songId}-${item.votedAt}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-slate-900">{item.title}</div>
                    {item.artist && (
                      <div className="truncate text-xs text-slate-500">{item.artist}</div>
                    )}
                  </div>
                  <span className="text-xs text-slate-500">{formatTime(item.votedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
