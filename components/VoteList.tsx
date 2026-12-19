/* eslint-disable @next/next/no-img-element -- 封面来自网易/B站等任意第三方域名，无法用 next/image 的 remotePatterns 白名单覆盖 */
export type SongItem = {
  id: string;
  platform: string;
  sourceId: string;
  title: string;
  artist?: string | null;
  coverUrl?: string | null;
  sourceUrl: string;
  voteCount: number;
  votedByMe: boolean;
  createdByMe: boolean;
  createdAt: string;
  expiresAt: string;
};

export default function VoteList({
  songs,
  onVote,
  disabled,
}: {
  songs: SongItem[];
  onVote: (songId: string) => void;
  disabled: boolean;
}) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
      <h2 className="mb-3 text-lg font-semibold">当前候选歌曲</h2>

      {songs.length === 0 ? (
        <p className="text-sm text-slate-400">暂无未过期候选歌曲。</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {songs.map((song) => (
            <article
              key={song.id}
              className="flex gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3"
            >
              {song.coverUrl ? (
                <img
                  src={song.coverUrl}
                  alt=""
                  className="h-20 w-20 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-xs text-slate-500">
                  无封面
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{song.title}</div>
                <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-400">
                  <span className="rounded bg-slate-800 px-2 py-0.5">
                    {song.platform === 'netease' ? '网易云' : 'B站'}
                  </span>
                  <span>{song.artist || '未知歌手/UP主'}</span>
                  {song.createdByMe && (
                    <span className="rounded bg-amber-900/60 px-2 py-0.5 text-amber-200">
                      我发起的
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="text-sm text-cyan-300">
                    票数：<strong>{song.voteCount}</strong>
                  </div>
                  <button
                    onClick={() => onVote(song.id)}
                    disabled={disabled || song.votedByMe}
                    className="rounded-lg bg-cyan-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {song.votedByMe ? '已投' : '投票'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}