'use client';

import { useState } from 'react';
import Turnstile, { isCaptchaEnabled } from '@/components/Turnstile';

type AdminSong = {
  id: string;
  platform: string;
  sourceId: string;
  title: string;
  artist?: string | null;
  sourceUrl: string;
  expiresAt: string;
  isExpired: boolean;
  voteCount: number;
};

type ResolveResult = {
  url: string | null;
  format: string | null;
  expiresAt: string | null;
  source: string;
  ytDlpCommand: string;
  note?: string;
};

export default function AdminPage() {
  const [token, setToken] = useState('');
  const [songs, setSongs] = useState<AdminSong[]>([]);
  const [platform, setPlatform] = useState<'netease' | 'bilibili'>('netease');
  const [sourceId, setSourceId] = useState('');
  const [resolveResult, setResolveResult] = useState<ResolveResult | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  // 清理完成后等待新的验证通过再自动刷新列表（token 一次性，无法在同一次操作里连续发两个请求）
  const [pendingReload, setPendingReload] = useState(false);

  const captchaPending = isCaptchaEnabled() && !captchaToken;

  function resetCaptcha() {
    setCaptchaToken(null);
    setCaptchaReset((n) => n + 1);
  }

  async function adminFetch<T>(
    url: string,
    init?: RequestInit,
    tokenOverride?: string | null
  ): Promise<T> {
    const turnstileToken = tokenOverride ?? captchaToken;

    try {
      const res = await fetch(url, {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'x-turnstile-token': turnstileToken || '',
          ...(init?.headers || {}),
        },
      });

      const json = await res.json().catch(() => ({
        ok: false,
        error: '响应解析失败',
      }));

      if (!json.ok) throw new Error(json.error || '请求失败');
      return json.data as T;
    } finally {
      // 每次请求后都重置，Turnstile token 只能使用一次
      resetCaptcha();
    }
  }

  async function loadSongs(options: { silent?: boolean; token?: string } = {}) {
    const { silent = false, token: explicitToken } = options;

    setPendingReload(false);

    if (!silent) {
      setError('');
      setMessage('');
    }

    try {
      const data = await adminFetch<{ songs: AdminSong[] }>(
        '/api/admin/songs',
        undefined,
        explicitToken
      );
      setSongs(data.songs);
      if (!silent) setMessage('已加载歌曲列表');
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    }
  }

  async function resolveUrl() {
    setError('');
    setMessage('');
    setResolveResult(null);
    try {
      const data = await adminFetch<{ result: ResolveResult }>(
        '/api/admin/resolve-url',
        {
          method: 'POST',
          body: JSON.stringify({ platform, sourceId }),
        }
      );
      setResolveResult(data.result);
      setMessage('解析完成');
    } catch (e) {
      setError(e instanceof Error ? e.message : '解析失败');
    }
  }

  async function cleanup() {
    setError('');
    setMessage('');
    try {
      const data = await adminFetch<{ songs: number; votes: number }>(
        '/api/admin/cleanup',
        { method: 'POST' }
      );
      setMessage(
        `清理完成：歌曲 ${data.songs} 条，投票 ${data.votes} 条；重新完成人机验证后会自动刷新列表`
      );
      setPendingReload(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '清理失败');
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">管理员控制台</h1>
        <p className="mt-1 text-sm text-slate-400">
          需要服务端 ADMIN_TOKEN。Token 仅保存在当前页面内存中。
        </p>
      </header>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <label className="block text-sm text-slate-300">ADMIN_TOKEN</label>
        <input
          value={token}
          onChange={(e) => setToken(e.target.value)}
          type="password"
          className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-cyan-500"
          placeholder="输入管理员 Token"
        />

        <div className="mt-3">
          <Turnstile
            onToken={(value) => {
              setCaptchaToken(value);
              if (value && pendingReload) {
                void loadSongs({ silent: true, token: value });
              }
            }}
            resetSignal={captchaReset}
          />
          {captchaPending && (
            <p className="mt-2 text-xs text-amber-300">
              每次管理操作前需要完成一次人机验证。
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => loadSongs()}
            disabled={!token || captchaPending}
            className="rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
          >
            查看全部歌曲
          </button>
          <button
            onClick={cleanup}
            disabled={!token || captchaPending}
            className="rounded-lg border border-rose-700 px-4 py-2 text-rose-200 disabled:opacity-50"
          >
            手动清理过期数据
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-700/60 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-700/60 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-200">
          {message}
        </div>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="text-lg font-semibold">获取歌曲 URL</h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as 'netease' | 'bilibili')}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2"
          >
            <option value="netease">网易云</option>
            <option value="bilibili">B站</option>
          </select>
          <input
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            placeholder="sourceId，例如网易歌曲 ID 或 B站 BV 号"
            className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 outline-none focus:border-cyan-500"
          />
          <button
            onClick={resolveUrl}
            disabled={!token || !sourceId.trim() || captchaPending}
            className="rounded-xl bg-emerald-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
          >
            解析 URL
          </button>
        </div>

        {resolveResult && (
          <div className="mt-4 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-sm">
            <div>
              <span className="text-slate-400">URL：</span>
              <code className="break-all text-cyan-300">
                {resolveResult.url || '无（Mock 模式不伪造链接）'}
              </code>
            </div>
            <div>
              <span className="text-slate-400">格式：</span>
              {resolveResult.format || '未知'}
            </div>
            <div>
              <span className="text-slate-400">来源：</span>
              {resolveResult.source}
            </div>
            <div>
              <span className="text-slate-400">过期时间：</span>
              {resolveResult.expiresAt || '未提供/短时有效'}
            </div>
            <div>
              <span className="text-slate-400">yt-dlp 示例：</span>
              <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 p-2 text-xs text-slate-300">
                {resolveResult.ytDlpCommand}
              </pre>
            </div>
            {resolveResult.note && (
              <div className="text-amber-300">{resolveResult.note}</div>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="text-lg font-semibold">歌曲列表</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="p-2">歌曲</th>
                <th className="p-2">平台</th>
                <th className="p-2">sourceId</th>
                <th className="p-2">票数</th>
                <th className="p-2">过期时间</th>
              </tr>
            </thead>
            <tbody>
              {songs.map((song) => (
                <tr key={song.id} className="border-t border-slate-800">
                  <td className="p-2">
                    <div className="font-medium">{song.title}</div>
                    <div className="text-xs text-slate-400">
                      {song.artist || '-'}
                    </div>
                  </td>
                  <td className="p-2">{song.platform}</td>
                  <td className="p-2 text-xs">{song.sourceId}</td>
                  <td className="p-2">{song.voteCount}</td>
                  <td className="p-2 text-xs">
                    {song.expiresAt}
                    {song.isExpired && (
                      <span className="ml-2 text-rose-400">已过期</span>
                    )}
                  </td>
                </tr>
              ))}
              {songs.length === 0 && (
                <tr>
                  <td className="p-4 text-slate-400" colSpan={5}>
                    暂无数据，请输入 Token 后点击“查看全部歌曲”。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}