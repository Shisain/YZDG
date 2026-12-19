export type Me = {
  hasCreated: boolean;
  hasVoted: boolean;
  createdSongId?: string | null;
  votedSongId?: string | null;
};

export default function StatusBar({ me }: { me: Me | null }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1">
        本周期发起：
        <strong className={me?.hasCreated ? 'text-amber-300' : 'text-emerald-300'}>
          {me?.hasCreated ? '已发起' : '未发起'}
        </strong>
      </span>
      <span className="rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1">
        本周期投票：
        <strong className={me?.hasVoted ? 'text-amber-300' : 'text-emerald-300'}>
          {me?.hasVoted ? '已投票' : '未投票'}
        </strong>
      </span>
    </div>
  );
}