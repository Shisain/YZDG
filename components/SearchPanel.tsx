import type { SearchResult } from '@/lib/adapters/types';
import Cover from './Cover';
import Turnstile, { isCaptchaEnabled } from './Turnstile';

export default function SearchPanel({
  query,
  onQueryChange,
  onSearch,
  loading,
  results,
  selected,
  onSelect,
  onSubmit,
  submitting,
  hasCreated,
  captchaToken,
  onCaptchaToken,
  captchaResetSignal,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  onSearch: () => void;
  loading: boolean;
  results: SearchResult[];
  selected: SearchResult | null;
  onSelect: (item: SearchResult) => void;
  onSubmit: () => void;
  submitting: boolean;
  hasCreated: boolean;
  captchaToken: string | null;
  onCaptchaToken: (token: string | null) => void;
  captchaResetSignal: number;
}) {
  const isSelected = (item: SearchResult) =>
    selected?.platform === item.platform && selected?.sourceId === item.sourceId;

  const captchaPending = isCaptchaEnabled() && !captchaToken;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 shadow-xl">
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onSearch();
          }}
          placeholder="输入歌名、歌手或关键词搜索歌曲"
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-cyan-500"
        />
        <button
          onClick={onSearch}
          disabled={loading || !query.trim()}
          className="rounded-xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? '搜索中...' : '搜索'}
        </button>
      </div>

      {hasCreated && (
        <p className="mt-3 rounded-lg border border-amber-700/60 bg-amber-950/40 px-3 py-2 text-sm text-amber-200">
          本周期你已发起过点歌，可继续参与投票。
        </p>
      )}

      {results.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="text-sm text-slate-400">搜索结果</div>
          <div className="grid gap-3">
            {results.map((item) => (
              <div
                key={`${item.platform}-${item.sourceId}`}
                className={`flex items-center gap-3 rounded-xl border p-3 transition ${
                  isSelected(item)
                    ? 'border-cyan-400 bg-cyan-950/30'
                    : 'border-slate-800 bg-slate-950/50'
                }`}
              >
                <Cover
                  src={item.coverUrl}
                  title={item.title}
                  className="h-16 w-16"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{item.title}</div>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-400">
                    <span className="rounded bg-slate-800 px-2 py-0.5">
                      {item.platform === 'netease' ? '网易云' : 'B站'}
                    </span>
                    <span>{item.artist || '未知歌手/UP主'}</span>
                    <span className="truncate">ID: {item.sourceId}</span>
                  </div>
                  <a
                    href={item.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-block text-xs text-cyan-400 hover:underline"
                  >
                    查看来源
                  </a>
                </div>
                <button
                  onClick={() => onSelect(item)}
                  className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium ${
                    isSelected(item)
                      ? 'bg-cyan-500 text-slate-950'
                      : 'border border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500'
                  }`}
                >
                  {isSelected(item) ? '已选择' : '选择'}
                </button>
              </div>
            ))}
          </div>

          <Turnstile onToken={onCaptchaToken} resetSignal={captchaResetSignal} />

          <button
            onClick={onSubmit}
            disabled={!selected || submitting || hasCreated || captchaPending}
            className="w-full rounded-xl bg-emerald-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting
              ? '提交中...'
              : captchaPending
                ? '请先完成人机验证'
                : '发起点歌投票'}
          </button>
        </div>
      )}
    </section>
  );
}