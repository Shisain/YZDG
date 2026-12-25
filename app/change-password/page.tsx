'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { withShareCode } from '@/lib/client-url';

export default function ChangePasswordPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch(withShareCode('/api/auth/me'))
      .then((r) => r.json())
      .then((json) => {
        if (!json.ok || !json.data?.loggedIn) {
          router.replace(withShareCode('/login'));
          return;
        }
        setUsername(json.data.account.username || '');
      })
      .catch(() => router.replace(withShareCode('/login')));
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(withShareCode('/api/auth/change-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      const json = await res.json().catch(() => ({ ok: false, error: '链接不完整，请使用完整的访问网址（含 sharecode 参数）打开' }));
      if (!json.ok) {
        setError(json.error || '修改失败');
        return;
      }
      router.replace(withShareCode('/'));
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
          首次登录 · 修改密码
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          账号 <span className="font-mono text-cyan-700">{username || '…'}</span>{' '}
          当前使用初始密码，为保障账号安全，请先设置新密码（至少 8 位，不可与账号名相同）。
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-sm text-slate-700" htmlFor="old">
              原密码
            </label>
            <input
              id="old"
              type="password"
              autoComplete="current-password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-cyan-500"
              required
            />
          </div>
          <div>
            <label className="block text-sm text-slate-700" htmlFor="new">
              新密码
            </label>
            <input
              id="new"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-cyan-500"
              required
            />
          </div>
          <div>
            <label className="block text-sm text-slate-700" htmlFor="confirm">
              确认新密码
            </label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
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
            disabled={submitting || !oldPassword || !newPassword || !confirmPassword}
            className="w-full rounded-xl bg-slate-900 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
          >
            {submitting ? '提交中…' : '保存新密码并进入'}
          </button>
        </form>

        <button
          type="button"
          onClick={async () => {
            await fetch(withShareCode('/api/auth/logout'), { method: 'POST' });
            router.replace(withShareCode('/login'));
          }}
          className="mt-4 w-full text-center text-xs text-slate-500 hover:text-slate-900"
        >
          退出登录
        </button>
      </div>
    </main>
  );
}
