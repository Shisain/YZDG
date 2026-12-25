'use client';

import { useEffect, useState } from 'react';
import SearchPanel from '@/components/SearchPanel';
import TopChart, { type ChartItem } from '@/components/TopChart';
import RejectedTicker, { type RejectedSongItem } from '@/components/RejectedTicker';
import VoteList, { type SongItem } from '@/components/VoteList';
import StatusBar, { type Me } from '@/components/StatusBar';
import MyHistory, { type HistoryCreated, type HistoryVoted } from '@/components/MyHistory';
import InfoDialogs from '@/components/InfoDialogs';
import type { SearchResult } from '@/lib/adapters/types';
import { withShareCode } from '@/lib/client-url';

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(withShareCode(url), {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const json = await res.json().catch(() => ({
    ok: false,
    error: '链接不完整，请使用完整的访问网址（含 sharecode 参数）打开',
  }));

  if (!json.ok) {
    if (json.code === 'LOGIN_REQUIRED' || res.status === 401) {
      window.location.replace(withShareCode('/login'));
    } else if (json.code === 'MUST_CHANGE_PASSWORD') {
      window.location.replace(withShareCode('/change-password'));
    }
    throw new Error(json.error || '请求失败');
  }

  return json.data as T;
}

export default function Home() {
  const [me, setMe] = useState<Me | null>(null);
  const [songs, setSongs] = useState<SongItem[]>([]);
  const [chart, setChart] = useState<ChartItem[]>([]);
  const [rejectedSongs, setRejectedSongs] = useState<RejectedSongItem[]>([]);
  const [historyCreated, setHistoryCreated] = useState<HistoryCreated[]>([]);
  const [historyVoted, setHistoryVoted] = useState<HistoryVoted[]>([]);
  const [dismissedNoticeId, setDismissedNoticeId] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<SearchResult | null>(null);

  const [loadingSearch, setLoadingSearch] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  async function refreshAll(silent = false) {
    try {
      const m = await api<Me>('/api/me');
      setMe(m);

      const [s, c, h] = await Promise.all([
        api<{ songs: SongItem[]; rejectedSongs: RejectedSongItem[] }>('/api/songs/current'),
        api<{ items: ChartItem[] }>('/api/chart/top15'),
        api<{ created: HistoryCreated[]; voted: HistoryVoted[] }>('/api/my-history'),
      ]);

      setSongs(s.songs);
      setRejectedSongs(s.rejectedSongs || []);
      setChart(c.items);
      setHistoryCreated(h.created || []);
      setHistoryVoted(h.voted || []);
      setError('');
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : '加载失败');
    }
  }

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshAll(true).catch(() => {});
      }
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(withShareCode('/api/auth/me'));
        const json = await res.json().catch(() => ({ ok: false }));
        if (!alive) return;
        if (!json.ok || !json.data?.loggedIn) {
          window.location.replace(withShareCode('/login'));
          return;
        }
        if (json.data.account?.mustChangePassword) {
          window.location.replace(withShareCode('/change-password'));
          return;
        }
        await refreshAll();
      } catch {
        if (alive) window.location.replace(withShareCode('/login'));
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function handleLogout() {
    await fetch(withShareCode('/api/auth/logout'), { method: 'POST' });
    window.location.replace(withShareCode('/login'));
  }

  async function handleSearch() {
    if (!query.trim()) return;

    setError('');
    setMessage('');
    setLoadingSearch(true);

    try {
      const data = await api<{ results: SearchResult[] }>(
        `/api/search?q=${encodeURIComponent(query.trim())}`
      );
      setResults(data.results);
      setSelected(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '搜索失败');
    } finally {
      setLoadingSearch(false);
    }
  }

  async function handleSubmitSong() {
    if (!selected) return;

    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      await api('/api/songs', {
        method: 'POST',
        body: JSON.stringify({ ...selected, turnstileToken: captchaToken }),
      });

      setMessage('已发起点歌投票');
      setSelected(null);
      setResults([]);
      await refreshAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : '发起失败');
    } finally {
      setSubmitting(false);
      
      setCaptchaToken(null);
      setCaptchaReset((n) => n + 1);
    }
  }

  async function handleVote(songId: string) {
    setError('');
    setMessage('');
    setSubmitting(true);

    try {
      await api('/api/votes', {
        method: 'POST',
        body: JSON.stringify({ songId }),
      });

      setMessage('投票成功');
      await refreshAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : '投票失败');
    } finally {
      setSubmitting(false);
    }
  }

  if (!me) {
    return (
      <main className="yz-hero-sub flex min-h-screen items-center justify-center text-sm">
        正在验证登录状态…
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="yz-hero-title text-3xl font-extrabold tracking-tight sm:text-4xl">
            衍中点歌
          </h1>
          <p className="yz-hero-sub mt-2 text-sm sm:text-base">
            内部合规点歌与投票。下载行为需遵守版权和平台规则。
          </p>
        </div>
        <StatusBar
          me={me}
          onChangePassword={() => window.location.assign(withShareCode('/change-password'))}
          onLogout={handleLogout}
        />
      </header>

      <div className="flex justify-end">
        <InfoDialogs />
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {me.rejectedNotice && dismissedNoticeId !== me.rejectedNotice.songId && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <span>
            你的歌曲未审核通过：《{me.rejectedNotice.title}》
          </span>
          <button
            type="button"
            onClick={() => setDismissedNoticeId(me.rejectedNotice?.songId ?? null)}
            className="rounded-lg border border-rose-200 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
          >
            知道了
          </button>
        </div>
      )}

      <RejectedTicker songs={rejectedSongs} />

      <MyHistory created={historyCreated} voted={historyVoted} />

      <SearchPanel
        query={query}
        onQueryChange={setQuery}
        onSearch={handleSearch}
        loading={loadingSearch}
        results={results}
        selected={selected}
        onSelect={setSelected}
        onSubmit={handleSubmitSong}
        submitting={submitting}
        hasCreated={Boolean(me?.hasCreated)}
        captchaToken={captchaToken}
        onCaptchaToken={setCaptchaToken}
        captchaResetSignal={captchaReset}
      />

      <TopChart items={chart} />

      <VoteList
        songs={songs}
        onVote={handleVote}
        disabled={submitting || Boolean(me?.hasVoted)}
      />

      <footer className="yz-on-poster-muted space-y-2 pb-6 pt-4 text-xs sm:text-right">
        <p>仅用于内部合规点歌与播放；第三方平台内容版权归原平台/作者所有。</p>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:justify-end">
          <span className="font-medium text-slate-100">开发者：混世牛魔王</span>
          <span aria-hidden className="text-slate-400/70">
            |
          </span>
          <span className="font-medium text-slate-100">泗幸Shisain</span>
        </p>
      </footer>
    </main>
  );
}

