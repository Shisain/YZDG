'use client';

import { useEffect, useState } from 'react';
import SearchPanel from '@/components/SearchPanel';
import TopChart, { type ChartItem } from '@/components/TopChart';
import VoteList, { type SongItem } from '@/components/VoteList';
import StatusBar, { type Me } from '@/components/StatusBar';
import type { SearchResult } from '@/lib/adapters/types';

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const json = await res.json().catch(() => ({
    ok: false,
    error: '响应解析失败',
  }));

  if (!json.ok) {
    throw new Error(json.error || '请求失败');
  }

  return json.data as T;
}

export default function Home() {
  const [me, setMe] = useState<Me | null>(null);
  const [songs, setSongs] = useState<SongItem[]>([]);
  const [chart, setChart] = useState<ChartItem[]>([]);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [selected, setSelected] = useState<SearchResult | null>(null);

  const [loadingSearch, setLoadingSearch] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);

  async function refreshAll() {
    try {
      const m = await api<Me>('/api/me');
      setMe(m);

      const [s, c] = await Promise.all([
        api<{ songs: SongItem[] }>('/api/songs/current'),
        api<{ items: ChartItem[] }>('/api/chart/top15'),
      ]);

      setSongs(s.songs);
      setChart(c.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    }
  }

  useEffect(() => {
    void refreshAll();
  }, []);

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
      // Turnstile token 一次性使用，提交后必须重置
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

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white [text-shadow:0_2px_10px_rgba(0,0,0,0.55)] sm:text-3xl">
            衍中点歌
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            内部合规点歌与投票。下载行为需遵守版权和平台规则。
          </p>
        </div>
        <StatusBar me={me} />
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-700/60 bg-rose-950/40 px-4 py-3 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-700/60 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {message}
        </div>
      )}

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

      <footer className="space-y-2 pb-6 text-center text-xs text-slate-500">
        <p>仅用于内部合规点歌与播放；第三方平台内容版权归原平台/作者所有。</p>
        <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <a
            href="https://github.com/Shisain/YZDG"
            target="_blank"
            rel="noreferrer"
            className="text-slate-400 transition hover:text-cyan-400 hover:underline"
          >
            GitHub：Shisain/YZDG
          </a>
          <span aria-hidden className="text-slate-700">
            |
          </span>
          <a
            href="mailto:Zain1300811385@outlook.com"
            className="text-slate-400 transition hover:text-cyan-400 hover:underline"
          >
            Zain1300811385@outlook.com
          </a>
        </p>
      </footer>
    </main>
  );
}

