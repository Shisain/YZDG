'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { withShareCode } from '@/lib/client-url';
import InfoDialogs from '@/components/InfoDialogs';

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch(withShareCode('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const json = await res.json().catch(() => ({
        ok: false,
        error: '链接不完整，请使用完整的访问网址（含 sharecode 参数）打开',
      }));
      if (!json.ok) {
        setError(json.error || '登录失败');
        return;
      }
      router.replace(withShareCode(json.data?.mustChangePassword ? '/change-password' : '/'));
      router.refresh();
    } catch {
      setError('网络异常，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/60 bg-white/95 p-6 shadow-[0_24px_80px_-20px_rgba(2,6,23,0.8)] backdrop-blur-md sm:p-8">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          衍中点歌 · 账号登录
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          6 位账号：24 级 31–38 班、25 级 21–28 班、26 级 11–18 班 + 班内序号 01–46（如 252111）。
          初始密码为账号名，首次登录需修改密码。
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm text-slate-700" htmlFor="username">
              账号
            </label>
            <input
              id="username"
              value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="username"
              maxLength={6}
              placeholder="6 位数字，如 252111"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 font-mono tracking-widest outline-none focus:border-cyan-500"
              required
            />
          </div>

          <div>
            <label className="block text-sm text-slate-700" htmlFor="password">
              密码
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="初始密码同账号名"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-cyan-500"
              required
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || username.length !== 6 || !password}
            className="w-full rounded-xl bg-slate-900 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
          >
            {submitting ? '登录中…' : '登录'}
          </button>
        </form>

        <p className="mt-5 text-xs text-slate-500">
          每个 IP 最多登录 3 个账号。账号被封禁时，登录页会显示剩余封禁天数。
        </p>
        <div className="mt-4 flex justify-center">
          <InfoDialogs />
        </div>
      </div>
    </main>
  );
}
