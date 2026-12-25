export type RejectedSongItem = {
  id: string;
  title: string;
  artist?: string | null;
  reviewedAt?: string | null;
};

export default function RejectedTicker({
  songs,
}: {
  songs: RejectedSongItem[];
}) {
  if (songs.length === 0) return null;

  const renderItems = (copy: string) => (
    <div key={copy} className="flex shrink-0 items-center gap-8 pr-8">
      {songs.map((song) => (
        <span key={`${copy}-${song.id}`} className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
          <span className="rounded bg-rose-50 px-2 py-0.5 text-xs text-rose-700">
            未审核通过
          </span>
          <span className="font-medium text-slate-900">{song.title}</span>
          {song.artist && <span className="text-slate-500">- {song.artist}</span>}
        </span>
      ))}
    </div>
  );

  return (
    <section className="overflow-hidden rounded-xl border border-rose-200 bg-rose-50 px-3 py-2">
      <div className="flex items-center gap-3">
        <span className="shrink-0 text-xs font-semibold text-rose-700">
          未通过公示
        </span>
        <div className="relative flex-1 overflow-hidden">
          <div className="yz-marquee-track">
            {renderItems('a')}
            {renderItems('b')}
          </div>
        </div>
      </div>
    </section>
  );
}
