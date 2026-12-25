export type Me = {
  hasCreated: boolean;
  hasVoted: boolean;
  createdSongId?: string | null;
  votedSongId?: string | null;
  username?: string;
  rejectedNotice?: {
    songId: string;
    title: string;
    reviewedAt?: string | null;
  } | null;
  rejectedCount?: number;
};

export default function StatusBar({
  me,
  onChangePassword,
  onLogout,
}: {
  me: Me | null;
  onChangePassword?: () => void;
  onLogout?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      {me?.username && (
        <span className="rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-cyan-700">
          账号：<strong className="font-mono">{me.username}</strong>
        </span>
      )}
      <span className="rounded-full border border-slate-200 bg-white px-3 py-1">
        本周期发起：
        <strong className={me?.hasCreated ? 'text-amber-700' : 'text-emerald-700'}>
          {me?.hasCreated ? '已发起' : '未发起'}
        </strong>
      </span>
      <span className="rounded-full border border-slate-200 bg-white px-3 py-1">
        本周期投票：
        <strong className={me?.hasVoted ? 'text-amber-700' : 'text-emerald-700'}>
          {me?.hasVoted ? '已投票' : '未投票'}
        </strong>
      </span>
      {onChangePassword && (
        <button
          type="button"
          onClick={onChangePassword}
          className="rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-slate-700 backdrop-blur transition hover:border-cyan-500 hover:text-cyan-700"
        >
          修改密码
        </button>
      )}
      {onLogout && (
        <button
          type="button"
          onClick={onLogout}
          className="rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-slate-700 backdrop-blur transition hover:border-rose-300 hover:text-rose-700"
        >
          退出登录
        </button>
      )}
    </div>
  );
}
