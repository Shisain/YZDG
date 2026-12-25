'use client';

import { useEffect, useState } from 'react';
import Turnstile, { isCaptchaEnabled } from '@/components/Turnstile';
import { withShareCode } from '@/lib/client-url';

type AdminSong = {
  id: string;
  platform: string;
  sourceId: string;
  title: string;
  artist?: string | null;
  sourceUrl: string;
  createdByAccount?: string | null;
  createdByIp?: string | null;
  expiresAt: string;
  isExpired: boolean;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  reviewedAt?: string | null;
  voteCount: number;
};

type AdminAccount = {
  username: string;
  mustChangePwd: boolean;
  banned: boolean;
  permanentBan: boolean;
  banDays: number | null;
  daysLeft: number;
  bannedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  activeSessions: number;
  lastLoginIp: string | null;
};

type AccountStats = {
  totalPossible: number;
  totalActivated: number;
  bannedCount: number;
  onlineSessions: number;
  accounts: AdminAccount[];
};

type ResolveResult = {
  url: string | null;
  format: string | null;
  expiresAt: string | null;
  source: string;
  ytDlpCommand: string;
  note?: string;
};

type AttemptLog = {
  channel: string;
  plugin: string;
  ok: boolean;
  message: string;
  ms: number;
};

type DownloadJobItem = {
  songId: string;
  title: string;
  artist: string;
  platform: string;
  sourceId: string;
  status: 'pending' | 'downloading' | 'done' | 'failed';
  filename?: string;
  size?: number;
  channel?: string;
  plugin?: string;
  message?: string;
  logs: AttemptLog[];
};

type DownloadJob = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: 'queued' | 'running' | 'done' | 'partial' | 'failed';
  total: number;
  done: number;
  failed: number;
  folderName: string;
  items: DownloadJobItem[];
};

type AdminIdentity = {
  id: string;
  label: string;
  level: 1 | 2;
  enabled: boolean;
  isMaster: boolean;
  ip: string;
  ipApproval?: 'approved' | 'pending' | 'rejected';
};

type ManagedAdmin = {
  id: string;
  label: string;
  level: 1 | 2;
  enabled: boolean;
  isMaster: boolean;
  createdAt?: string;
  lastUsedAt?: string | null;
  lastIp?: string | null;
  approvedIps?: Array<{ ip: string; requestedAt?: string; reviewedAt?: string }>;
  pendingIps?: number;
};

type IpApproval = {
  id: string;
  adminId: string;
  label: string;
  level: number;
  ip: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
};

export default function AdminPage() {
  const [token, setToken] = useState('');
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [identityToken, setIdentityToken] = useState('');
  const [ipApprovalNotice, setIpApprovalNotice] = useState('');
  const [managed, setManaged] = useState<{
    admins: ManagedAdmin[];
    ipApprovals: IpApproval[];
  } | null>(null);
  const [newAdminLabel, setNewAdminLabel] = useState('');
  const [newAdminLevel, setNewAdminLevel] = useState<1 | 2>(1);
  const [issuedToken, setIssuedToken] = useState<{
    label: string;
    level: number;
    token: string;
  } | null>(null);
  const [songs, setSongs] = useState<AdminSong[]>([]);
  const [platform, setPlatform] = useState<'netease' | 'bilibili'>('netease');
  const [sourceId, setSourceId] = useState('');
  const [resolveResult, setResolveResult] = useState<ResolveResult | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [accountQuery, setAccountQuery] = useState('');
  const [accountStats, setAccountStats] = useState<AccountStats | null>(null);
  const [banDaysInput, setBanDaysInput] = useState('7');
  const [banPermanent, setBanPermanent] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [downloadJob, setDownloadJob] = useState<DownloadJob | null>(null);
  const [saveStatus, setSaveStatus] = useState('');
  const [expandedLogs, setExpandedLogs] = useState<number | null>(null);

  const captchaPending = isCaptchaEnabled() && !captchaToken;

  function resetCaptcha() {
    setCaptchaToken(null);
    setCaptchaReset((n) => n + 1);
  }

  function persistAdminToken(value: string) {
    if (typeof document === 'undefined') return;
    document.cookie = `adminToken=${encodeURIComponent(value)}; path=/; SameSite=Lax`;
  }

  
  async function adminFetch<T>(
    url: string,
    init: RequestInit | undefined,
    turnstileToken: string | null
  ): Promise<T> {
    persistAdminToken(token);

    const separator = url.includes('?') ? '&' : '?';
    const requestUrl = token
      ? `${url}${separator}adminToken=${encodeURIComponent(token)}`
      : url;

    const res = await fetch(withShareCode(requestUrl), {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'x-admin-token': token,
        'x-turnstile-token': turnstileToken || '',
        ...(init?.headers || {}),
      },
    });

    const json = await res.json().catch(() => ({
      ok: false,
      error: '响应解析失败',
    }));

    if (!json.ok) {
      const err = new Error(json.error || '请求失败') as Error & { code?: string };
      err.code = json.code;
      throw err;
    }
    return json.data as T;
  }

  const isLevel2 = identity?.level === 2;

  
  async function verifyIdentity() {
    setError('');
    setIpApprovalNotice('');
    if (!token.trim()) {
      setIdentity(null);
      setIdentityToken('');
      setManaged(null);
      setError('请先输入管理员 Token');
      return false;
    }
    try {
      const data = await adminFetch<{ identity: AdminIdentity }>(
        '/api/admin/session',
        undefined,
        null
      );
      setIdentity(data.identity);
      setIdentityToken(token);
      setMessage(
        data.identity.level === 2
          ? `已识别为「${data.identity.label}」· 二级管理员（全部权限）`
          : `已识别为「${data.identity.label}」· 一级管理员（仅可审核歌曲与下载）`
      );
      if (data.identity.level === 1) {
        setManaged(null);
      }
      return true;
    } catch (e: any) {
      setIdentity(null);
      setIdentityToken('');
      setManaged(null);
      if (e?.code === 'IP_APPROVAL_PENDING' || e?.code === 'IP_APPROVAL_REJECTED') {
        setIpApprovalNotice(
          e?.code === 'IP_APPROVAL_REJECTED'
            ? '该 IP 已被二级管理员拒绝，请联系二级管理员重新确认后再验证身份。'
            : '这是该一级管理员在新 IP 登录，已向二级管理员提交确认申请；请二级管理员在「一级管理员新 IP 审批」中通过后，再点「验证身份」。'
        );
      } else {
        setError(e instanceof Error ? e.message : '身份验证失败');
      }
      return false;
    }
  }

  async function ensureIdentity() {
    if (identity && identityToken === token) return true;
    return verifyIdentity();
  }

  async function loadManage() {
    if (!(await ensureIdentity())) return;
    if (!isLevel2) {
      setError('权限不足：管理员账号与新 IP 审批仅限二级管理员');
      return;
    }
    setError('');
    setMessage('');
    const usedToken = captchaToken;
    try {
      const data = await adminFetch<{
        admins: ManagedAdmin[];
        ipApprovals: IpApproval[];
      }>('/api/admin/manage', undefined, usedToken);
      setManaged(data);
      setMessage('已加载管理员账号与新 IP 审批列表');
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载管理列表失败');
    } finally {
      resetCaptcha();
    }
  }

  async function manageAction(
    body: Record<string, unknown>,
    successText: string,
    showToken = false
  ) {
    setError('');
    setMessage('');
    setIssuedToken(null);
    const usedToken = captchaToken;
    try {
      const data = await adminFetch<any>(
        '/api/admin/manage',
        { method: 'POST', body: JSON.stringify(body) },
        usedToken
      );
      if (showToken && data?.token) {
        setIssuedToken({
          label: data.admin?.label || String(body.label || ''),
          level: data.admin?.level || Number(body.level || 1),
          token: data.token,
        });
      }
      setMessage(successText);
      await adminFetch<{ admins: ManagedAdmin[]; ipApprovals: IpApproval[] }>(
        '/api/admin/manage',
        undefined,
        usedToken
      ).then(setManaged);
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败');
    } finally {
      resetCaptcha();
    }
  }

  
  async function fetchSongs(turnstileToken: string | null) {
    const data = await adminFetch<{ songs: AdminSong[] }>(
      '/api/admin/songs',
      undefined,
      turnstileToken
    );
    setSongs(data.songs);
  }

  async function loadSongs() {
    setError('');
    setMessage('');
    if (!(await ensureIdentity())) return;
    try {
      await fetchSongs(captchaToken);
      setMessage('已加载歌曲列表');
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      
      resetCaptcha();
    }
  }

  async function resolveUrl() {
    setError('');
    setMessage('');
    setResolveResult(null);
    if (!(await ensureIdentity())) return;
    try {
      const data = await adminFetch<{ result: ResolveResult }>(
        '/api/admin/resolve-url',
        {
          method: 'POST',
          body: JSON.stringify({ platform, sourceId }),
        },
        captchaToken
      );
      setResolveResult(data.result);
      setMessage('解析完成');
    } catch (e) {
      setError(e instanceof Error ? e.message : '解析失败');
    } finally {
      resetCaptcha();
    }
  }

  async function cleanup() {
    setError('');
    setMessage('');
    if (!(await ensureIdentity())) return;
    if (!isLevel2) {
      setError('权限不足：清理过期数据仅限二级管理员');
      return;
    }
    
    const usedToken = captchaToken;
    try {
      const data = await adminFetch<{ songs: number; votes: number }>(
        '/api/admin/cleanup',
        { method: 'POST' },
        usedToken
      );
      await fetchSongs(usedToken);
      setMessage(`清理完成：歌曲 ${data.songs} 条，投票 ${data.votes} 条`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '清理失败');
    } finally {
      resetCaptcha();
    }
  }

  async function setSongReview(songId: string, status: 'approved' | 'rejected') {
    setError('');
    setMessage('');
    if (!(await ensureIdentity())) return;
    const usedToken = captchaToken;
    try {
      await adminFetch(
        '/api/admin/review',
        {
          method: 'POST',
          body: JSON.stringify({ songId, status }),
        },
        usedToken
      );
      await fetchSongs(usedToken);
      setMessage(status === 'approved' ? '已通过审核，歌曲进入饼图与投票列表' : '已标记不通过，已通知提交者并加入未通过公示');
    } catch (e) {
      setError(e instanceof Error ? e.message : '审核操作失败');
    } finally {
      resetCaptcha();
    }
  }

  async function cleanupRejected() {
    setError('');
    setMessage('');
    if (!(await ensureIdentity())) return;
    if (!isLevel2) {
      setError('权限不足：清理未通过歌曲仅限二级管理员');
      return;
    }
    const usedToken = captchaToken;
    try {
      const data = await adminFetch<{ rejected: number }>(
        '/api/admin/cleanup-rejected',
        { method: 'POST' },
        usedToken
      );
      await fetchSongs(usedToken);
      setMessage(`已清理未通过歌曲 ${data.rejected} 首`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '清理未通过歌曲失败');
    } finally {
      resetCaptcha();
    }
  }

  async function fetchAccounts(turnstileToken: string | null, q = accountQuery) {
    const data = await adminFetch<AccountStats>(
      `/api/admin/accounts?q=${encodeURIComponent(q)}`,
      undefined,
      turnstileToken
    );
    setAccountStats(data);
  }

  async function loadAccounts() {
    setError('');
    setMessage('');
    if (!(await ensureIdentity())) return;
    if (!isLevel2) {
      setError('权限不足：账号管理仅限二级管理员');
      return;
    }
    const usedToken = captchaToken;
    try {
      await fetchAccounts(usedToken);
      setMessage('已加载账号列表');
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载账号失败');
    } finally {
      resetCaptcha();
    }
  }

  async function setAccountBan(username: string, action: 'ban' | 'unban') {
    setError('');
    setMessage('');
    if (!(await ensureIdentity())) return;
    if (!isLevel2) {
      setError('权限不足：账号管理仅限二级管理员');
      return;
    }
    const usedToken = captchaToken;
    try {
      await adminFetch(
        '/api/admin/accounts',
        {
          method: 'POST',
          body: JSON.stringify({
            action,
            username,
            days: Number(banDaysInput) || 7,
            permanent: banPermanent,
          }),
        },
        usedToken
      );
      await fetchAccounts(usedToken);
      setMessage(action === 'ban' ? `已封禁账号 ${username}` : `已解封账号 ${username}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '操作失败');
    } finally {
      resetCaptcha();
    }
  }

  const activeJobId = downloadJob?.id;
  const activeJobStatus = downloadJob?.status;
  useEffect(() => {
    if (!activeJobId || !token) return;
    if (activeJobStatus !== 'queued' && activeJobStatus !== 'running') return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(
          withShareCode(`/api/admin/downloads?jobId=${encodeURIComponent(activeJobId)}&adminToken=${encodeURIComponent(token)}`),
          { cache: 'no-store' }
        );
        const json = await res.json();
        if (json?.ok && json.data?.job) setDownloadJob(json.data.job);
      } catch {
        return;
      }
    }, 1200);
    return () => clearInterval(timer);
  }, [activeJobId, activeJobStatus, token]);

  const allSelected = songs.length > 0 && selectedIds.length === songs.length;

  function toggleAllSongs() {
    setSelectedIds(allSelected ? [] : songs.map((s) => s.id));
  }

  function toggleSong(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function startBatchDownload() {
    if (selectedIds.length === 0) return;
    setError('');
    setMessage('');
    if (!(await ensureIdentity())) return;
    setSaveStatus('');
    setExpandedLogs(null);
    const usedToken = captchaToken;
    try {
      const data = await adminFetch<{ job: DownloadJob }>(
        '/api/admin/downloads',
        {
          method: 'POST',
          body: JSON.stringify({ songIds: selectedIds }),
        },
        usedToken
      );
      setDownloadJob(data.job);
      setMessage(
        `已挂起下载任务：${data.job.total} 首歌，将按序尝试 10 个已验证插件与 GitHub 网易云 API`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '创建下载任务失败');
    } finally {
      resetCaptcha();
    }
  }

  function fileUrl(jobId: string, index: number | 'report') {
    const q =
      index === 'report'
        ? `report=1`
        : `index=${index}`;
    return withShareCode(`/api/admin/downloads/file?jobId=${encodeURIComponent(jobId)}&${q}&adminToken=${encodeURIComponent(token)}`);
  }

  async function saveToFolder() {
    if (!downloadJob || !token) return;
    const picker = (window as any).showDirectoryPicker;
    if (typeof picker !== 'function') {
      setSaveStatus(
        '当前浏览器不支持直接写入文件夹，请使用电脑版 Edge 或 Chrome 打开本页；也可点「逐首下载」。'
      );
      return;
    }
    setSaveStatus('请选择电脑上要保存歌曲的文件夹…');
    try {
      const root = await picker({ mode: 'readwrite' });
      const folder = await root.getDirectoryHandle(downloadJob.folderName, {
        create: true,
      });
      let count = 0;
      for (let i = 0; i < downloadJob.items.length; i++) {
        const item = downloadJob.items[i];
        if (item.status !== 'done' || !item.filename) continue;
        setSaveStatus(`正在写入 ${count + 1}：${item.filename}`);
        const res = await fetch(fileUrl(downloadJob.id, i), { cache: 'no-store' });
        if (!res.ok) throw new Error(`读取 ${item.filename} 失败（HTTP ${res.status}）`);
        const buf = await res.arrayBuffer();
        const handle = await folder.getFileHandle(item.filename, { create: true });
        const writable = await handle.createWritable();
        await writable.write(new Uint8Array(buf));
        await writable.close();
        count++;
      }
      try {
        const rep = await fetch(fileUrl(downloadJob.id, 'report'), { cache: 'no-store' });
        if (rep.ok) {
          const txt = await rep.arrayBuffer();
          const handle = await folder.getFileHandle('下载报告.txt', { create: true });
          const writable = await handle.createWritable();
          await writable.write(new Uint8Array(txt));
          await writable.close();
        }
      } catch {
        
      }
      setSaveStatus(
        `已完成：${count} 首歌曲直接写入文件夹「${downloadJob.folderName}」（无压缩包）`
      );
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        setSaveStatus('已取消保存');
        return;
      }
      setSaveStatus('保存失败：' + (e?.message || String(e)));
    }
  }

  function saveOneByOne() {
    if (!downloadJob) return;
    let count = 0;
    downloadJob.items.forEach((item, i) => {
      if (item.status !== 'done' || !item.filename) return;
      const a = document.createElement('a');
      a.href = fileUrl(downloadJob.id, i);
      a.download = item.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      count++;
    });
    setSaveStatus(
      count > 0
        ? `已发起 ${count} 个文件的下载，请允许浏览器「下载多个文件」。`
        : '当前没有已下载完成的歌曲。'
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-bold">管理员控制台</h1>
        <p className="mt-1 text-sm text-slate-500">
          同一界面输入不同 Token 自动分层：一级 = 审核歌曲与下载（5 个账号，新 IP 需二级确认）；
          二级 = 管理管理员账号与全部设置（4 个账号）。Token 仅保存在当前页面内存中。
        </p>
        {identity && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span
              className={
                identity.level === 2
                  ? 'rounded-full border border-amber-500/70 bg-amber-50 px-3 py-1 font-semibold text-amber-700'
                  : 'rounded-full border border-cyan-300 bg-cyan-50 px-3 py-1 font-semibold text-cyan-700'
              }
            >
              {identity.level === 2 ? '二级管理员 · 全部权限' : '一级管理员 · 仅审核歌曲与下载'}
            </span>
            <span className="rounded-full border border-slate-200 px-3 py-1 text-slate-700">
              {identity.label}
            </span>
            <span className="rounded-full border border-slate-200 px-3 py-1 font-mono text-slate-500">
              当前 IP：{identity.ip}
            </span>
            <button
              onClick={() => {
                setIdentity(null);
                setIdentityToken('');
                setManaged(null);
                setSongs([]);
                setAccountStats(null);
                setDownloadJob(null);
                setMessage('已切换身份，请输入新的 Token');
              }}
              className="rounded-full border border-slate-300 px-3 py-1 text-slate-700 hover:border-slate-400"
            >
              切换账号
            </button>
          </div>
        )}
      </header>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <label className="block text-sm text-slate-700">管理员 Token</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              if (identity && e.target.value !== identityToken) {
                setIdentity(null);
                setIdentityToken('');
                setManaged(null);
                setIpApprovalNotice('');
              }
            }}
            type="password"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-cyan-500"
            placeholder="粘贴一级或二级管理员 Token"
          />
          <button
            onClick={verifyIdentity}
            disabled={!token.trim()}
            className="rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white transition hover:bg-slate-700 disabled:opacity-50"
          >
            验证身份
          </button>
        </div>

        {ipApprovalNotice && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
            {ipApprovalNotice}
          </div>
        )}

        <div className="mt-3">
          <Turnstile onToken={setCaptchaToken} resetSignal={captchaReset} />
          {captchaPending && (
            <p className="mt-2 text-xs text-amber-700">
              每次管理操作前需要完成一次人机验证。
            </p>
          )}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={loadSongs}
            disabled={!token || captchaPending}
            className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            查看全部歌曲
          </button>
          {isLevel2 && (
            <>
              <button
                onClick={loadAccounts}
                disabled={!token || captchaPending}
                className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                查看账号列表
              </button>
              <button
                onClick={cleanup}
                disabled={!token || captchaPending}
                className="rounded-lg border border-rose-200 px-4 py-2 text-rose-700 disabled:opacity-50"
              >
                手动清理过期数据
              </button>
              <button
                onClick={cleanupRejected}
                disabled={!token || captchaPending}
                className="rounded-lg border border-amber-200 px-4 py-2 text-amber-700 disabled:opacity-50"
              >
                清理未通过歌曲
              </button>
              <button
                onClick={loadManage}
                disabled={!token || captchaPending}
                className="rounded-lg border border-violet-200 px-4 py-2 text-violet-700 disabled:opacity-50"
              >
                管理员与新 IP 审批
              </button>
            </>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {isLevel2 && (
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">获取歌曲 URL</h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value as 'netease' | 'bilibili')}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2"
          >
            <option value="netease">网易云</option>
            <option value="bilibili">B站</option>
          </select>
          <input
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            placeholder="sourceId，例如网易歌曲 ID 或 B站 BV 号"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 outline-none focus:border-cyan-500"
          />
          <button
            onClick={resolveUrl}
            disabled={!token || !sourceId.trim() || captchaPending}
            className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            解析 URL
          </button>
        </div>

        {resolveResult && (
          <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
            <div>
              <span className="text-slate-500">URL：</span>
              <code className="break-all text-cyan-700">
                {resolveResult.url || '无（Mock 模式不伪造链接）'}
              </code>
            </div>
            <div>
              <span className="text-slate-500">格式：</span>
              {resolveResult.format || '未知'}
            </div>
            <div>
              <span className="text-slate-500">来源：</span>
              {resolveResult.source}
            </div>
            <div>
              <span className="text-slate-500">过期时间：</span>
              {resolveResult.expiresAt || '未提供/短时有效'}
            </div>
            <div>
              <span className="text-slate-500">yt-dlp 示例：</span>
              <pre className="mt-1 overflow-x-auto rounded-lg bg-white p-2 text-xs text-slate-700">
                {resolveResult.ytDlpCommand}
              </pre>
            </div>
            {resolveResult.note && (
              <div className="text-amber-700">{resolveResult.note}</div>
            )}
          </div>
        )}
      </section>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">歌曲列表与批量下载</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">
              已选 {selectedIds.length} / {songs.length} 首
            </span>
            <button
              onClick={startBatchDownload}
              disabled={!token || selectedIds.length === 0 || captchaPending}
              className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              批量挂起下载
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          按顺序尝试 10 个已实测可用的 MusicFree 插件 + GitHub 原版网易云 API，首个可用即下载；
          任务在后台挂起，完成后可直接写入电脑文件夹（不生成压缩包）。
        </p>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="text-slate-500">
              <tr>
                <th className="p-2">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAllSongs}
                    disabled={songs.length === 0}
                    aria-label="全选歌曲"
                  />
                </th>
                <th className="p-2">歌曲</th>
                <th className="p-2">平台</th>
                <th className="p-2">sourceId</th>
                <th className="p-2">点歌账号</th>
                <th className="p-2">点歌 IP</th>
                <th className="p-2">票数</th>
                <th className="p-2">审核</th>
                <th className="p-2">过期时间</th>
              </tr>
            </thead>
            <tbody>
              {songs.map((song) => (
                <tr key={song.id} className="border-t border-slate-200">
                  <td className="p-2">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(song.id)}
                      onChange={() => toggleSong(song.id)}
                      aria-label={`选择 ${song.title}`}
                    />
                  </td>
                  <td className="p-2">
                    <div className="font-medium">{song.title}</div>
                    <div className="text-xs text-slate-500">
                      {song.artist || '-'}
                    </div>
                  </td>
                  <td className="p-2">{song.platform}</td>
                  <td className="p-2 text-xs">{song.sourceId}</td>
                  <td className="p-2 font-mono text-xs text-cyan-700">
                    {song.createdByAccount || '历史匿名'}
                  </td>
                  <td className="p-2 font-mono text-xs text-slate-700">
                    {song.createdByIp || '-'}
                  </td>
                  <td className="p-2">{song.voteCount}</td>
                  <td className="p-2">
                    <div className="flex flex-wrap items-center gap-1">
                      <span
                        className={
                          song.reviewStatus === 'approved'
                            ? 'mr-1 text-xs text-emerald-700'
                            : song.reviewStatus === 'rejected'
                              ? 'mr-1 text-xs text-rose-700'
                              : 'mr-1 text-xs text-amber-700'
                        }
                      >
                        {song.reviewStatus === 'approved'
                          ? '已通过'
                          : song.reviewStatus === 'rejected'
                            ? '未通过'
                            : '待审核'}
                      </span>
                      <button
                        onClick={() => setSongReview(song.id, 'approved')}
                        disabled={!token || captchaPending}
                        className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                      >
                        通过
                      </button>
                      <button
                        onClick={() => setSongReview(song.id, 'rejected')}
                        disabled={!token || captchaPending}
                        className="rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                      >
                        不通过
                      </button>
                    </div>
                  </td>
                  <td className="p-2 text-xs">
                    {song.expiresAt}
                    {song.isExpired && (
                      <span className="ml-2 text-rose-700">已过期</span>
                    )}
                  </td>
                </tr>
              ))}
              {songs.length === 0 && (
                <tr>
                  <td className="p-4 text-slate-500" colSpan={9}>
                    暂无数据，请输入 Token 后点击“查看全部歌曲”。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {downloadJob && (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold">
                  下载任务 {downloadJob.folderName}
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  状态：
                  {downloadJob.status === 'queued'
                    ? '排队中'
                    : downloadJob.status === 'running'
                      ? '后台下载中'
                      : downloadJob.status === 'done'
                        ? '全部成功'
                        : downloadJob.status === 'partial'
                          ? '部分成功'
                          : '全部失败'}
                  {' · '}成功 {downloadJob.done} / 失败 {downloadJob.failed} / 共{' '}
                  {downloadJob.total}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={saveToFolder}
                  disabled={downloadJob.done === 0 || !token}
                  className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
                >
                  保存到电脑文件夹
                </button>
                <button
                  onClick={saveOneByOne}
                  disabled={downloadJob.done === 0 || !token}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 disabled:opacity-50"
                >
                  逐首下载（备用）
                </button>
              </div>
            </div>

            {(downloadJob.status === 'queued' || downloadJob.status === 'running') && (
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-cyan-600 transition-all"
                  style={{
                    width: `${Math.round(
                      ((downloadJob.done + downloadJob.failed) /
                        Math.max(1, downloadJob.total)) *
                        100
                    )}%`,
                  }}
                />
              </div>
            )}

            {saveStatus && (
              <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {saveStatus}
              </div>
            )}

            <div className="mt-3 space-y-1 text-xs">
              {downloadJob.items.map((item, idx) => (
                <div
                  key={`${downloadJob.id}-${idx}`}
                  className="rounded-lg border border-slate-200 px-3 py-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="mr-2 text-slate-500">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {item.title}
                      {item.artist ? ` - ${item.artist}` : ''}
                    </span>
                    <span
                      className={
                        item.status === 'done'
                          ? 'text-emerald-700'
                          : item.status === 'failed'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                      }
                    >
                      {item.status === 'done'
                        ? `成功 · ${item.plugin} · ${(
                            (item.size || 0) / 1024 / 1024
                          ).toFixed(2)} MB`
                        : item.status === 'failed'
                          ? '失败'
                          : item.status === 'downloading'
                            ? '下载中…'
                            : '等待中'}
                    </span>
                  </div>
                  {item.status === 'failed' && item.message && (
                    <div className="mt-1 text-rose-700">{item.message}</div>
                  )}
                  {item.logs.length > 0 && (
                    <div className="mt-1">
                      <button
                        onClick={() =>
                          setExpandedLogs(expandedLogs === idx ? null : idx)
                        }
                        className="text-cyan-700 underline decoration-dotted"
                      >
                        {expandedLogs === idx
                          ? '收起插件尝试记录'
                          : `查看插件尝试记录（${item.logs.length} 条）`}
                      </button>
                      {expandedLogs === idx && (
                        <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-lg bg-white p-2 font-mono text-[11px] text-slate-700">
                          {item.logs.map((l, li) => (
                            <div key={li}>
                              <span className={l.ok ? 'text-emerald-700' : 'text-slate-500'}>
                                {l.ok ? 'OK ' : 'ERR'}
                              </span>{' '}
                              {l.channel}: {l.message} ({l.ms}ms)
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {isLevel2 && (
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-lg font-semibold">账号管理（二级管理员）</h2>
        {accountStats && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full border border-slate-200 px-3 py-1">
              账号总数：{accountStats.totalPossible}
            </span>
            <span className="rounded-full border border-slate-200 px-3 py-1">
              已激活：{accountStats.totalActivated}
            </span>
            <span className="rounded-full border border-rose-200 px-3 py-1 text-rose-700">
              已封禁：{accountStats.bannedCount}
            </span>
            <span className="rounded-full border border-slate-200 px-3 py-1">
              在线会话：{accountStats.onlineSessions}
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            value={accountQuery}
            onChange={(e) => setAccountQuery(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="搜索账号（可输入前几位，如 2521）"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 outline-none focus:border-cyan-500"
          />
          <label className="flex items-center gap-1 text-xs text-slate-700">
            封禁天数
            <input
              type="number"
              min={1}
              max={3650}
              value={banDaysInput}
              onChange={(e) => setBanDaysInput(e.target.value)}
              className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5"
            />
          </label>
          <label className="flex items-center gap-1 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={banPermanent}
              onChange={(e) => setBanPermanent(e.target.checked)}
            />
            永久封禁
          </label>
          <button
            onClick={loadAccounts}
            disabled={!token || captchaPending}
            className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            查询账号
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-slate-500">
              <tr>
                <th className="p-2">账号</th>
                <th className="p-2">状态</th>
                <th className="p-2">封禁信息</th>
                <th className="p-2">最近登录 IP</th>
                <th className="p-2">在线会话</th>
                <th className="p-2">操作</th>
              </tr>
            </thead>
            <tbody>
              {(accountStats?.accounts || []).map((a) => (
                <tr key={a.username} className="border-t border-slate-200">
                  <td className="p-2 font-mono text-cyan-700">{a.username}</td>
                  <td className="p-2">
                    {a.banned ? (
                      <span className="text-rose-700">已封禁</span>
                    ) : a.mustChangePwd ? (
                      <span className="text-amber-700">待首次改密</span>
                    ) : (
                      <span className="text-emerald-700">正常</span>
                    )}
                  </td>
                  <td className="p-2 text-xs text-slate-700">
                    {a.permanentBan
                      ? `永久封禁（已封禁 ${a.daysLeft} 天）`
                      : a.banned
                        ? `还剩 ${a.daysLeft} 天（共 ${a.banDays} 天）`
                        : '-'}
                  </td>
                  <td className="p-2 font-mono text-xs">{a.lastLoginIp || '-'}</td>
                  <td className="p-2">{a.activeSessions}</td>
                  <td className="p-2">
                    {a.banned ? (
                      <button
                        onClick={() => setAccountBan(a.username, 'unban')}
                        disabled={!token || captchaPending}
                        className="rounded-lg border border-emerald-200 px-3 py-1 text-xs text-emerald-700 disabled:opacity-50"
                      >
                        解封
                      </button>
                    ) : (
                      <button
                        onClick={() => setAccountBan(a.username, 'ban')}
                        disabled={!token || captchaPending}
                        className="rounded-lg border border-rose-200 px-3 py-1 text-xs text-rose-700 disabled:opacity-50"
                      >
                        封禁
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {(accountStats?.accounts || []).length === 0 && (
                <tr>
                  <td className="p-4 text-slate-500" colSpan={6}>
                    暂无账号，点击“查询账号”加载（仅显示已激活的账号；封禁任意合法账号会自动创建记录）。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {isLevel2 && (
        <section className="rounded-2xl border border-violet-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-violet-700">
              管理员权限与新 IP 审批（二级管理员专属）
            </h2>
            <button
              onClick={loadManage}
              disabled={!token || captchaPending}
              className="rounded-xl border border-violet-200 px-4 py-2 text-xs text-violet-700 disabled:opacity-50"
            >
              刷新管理员与审批列表
            </button>
          </div>

          {issuedToken && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
              <div className="font-semibold text-emerald-700">
                已生成「{issuedToken.label}」（
                {issuedToken.level === 2 ? '二级' : '一级'}）Token，请立即复制保存，仅显示一次：
              </div>
              <code className="mt-2 block break-all rounded-lg bg-white p-2 font-mono text-xs text-emerald-700">
                {issuedToken.token}
              </code>
            </div>
          )}

          <h3 className="mt-5 font-semibold">一级管理员新 IP 审批</h3>
          <p className="mt-1 text-xs text-slate-500">
            一级管理员在新 IP 登录时会自动提交申请，必须在此点「通过」后才能进入；「拒绝」会阻止该 IP 访问。
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2">一级管理员</th>
                  <th className="p-2">申请 IP</th>
                  <th className="p-2">状态</th>
                  <th className="p-2">申请时间</th>
                  <th className="p-2">处理人 / 时间</th>
                  <th className="p-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {(managed?.ipApprovals || []).map((p) => (
                  <tr key={p.id} className="border-t border-slate-200">
                    <td className="p-2 text-cyan-700">{p.label}</td>
                    <td className="p-2 font-mono text-xs">{p.ip}</td>
                    <td className="p-2 text-xs">
                      {p.status === 'pending' ? (
                        <span className="text-amber-700">待确认</span>
                      ) : p.status === 'approved' ? (
                        <span className="text-emerald-700">已通过</span>
                      ) : (
                        <span className="text-rose-700">已拒绝</span>
                      )}
                    </td>
                    <td className="p-2 text-xs text-slate-500">{fmtDate(p.requestedAt)}</td>
                    <td className="p-2 text-xs text-slate-500">
                      {p.reviewedBy ? `${p.reviewedBy} · ${fmtDate(p.reviewedAt)}` : '-'}
                    </td>
                    <td className="p-2">
                      {p.status === 'pending' ? (
                        <div className="flex gap-1">
                          <button
                            onClick={() =>
                              manageAction(
                                { action: 'decideIp', id: p.id, status: 'approved' },
                                `已允许 ${p.label} 在 IP ${p.ip} 登录`
                              )
                            }
                            disabled={captchaPending}
                            className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"
                          >
                            通过
                          </button>
                          <button
                            onClick={() =>
                              manageAction(
                                { action: 'decideIp', id: p.id, status: 'rejected' },
                                `已拒绝 ${p.label} 在 IP ${p.ip} 登录`
                              )
                            }
                            disabled={captchaPending}
                            className="rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white disabled:opacity-40"
                          >
                            拒绝
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() =>
                            manageAction(
                              { action: 'deleteIp', id: p.id },
                              '已删除该 IP 记录'
                            )
                          }
                          disabled={captchaPending}
                          className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-700 disabled:opacity-40"
                        >
                          {p.status === 'approved' ? '撤销授权' : '删除记录'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {(managed?.ipApprovals || []).length === 0 && (
                  <tr>
                    <td className="p-4 text-slate-500" colSpan={6}>
                      暂无新 IP 申请，点击“刷新管理员与审批列表”查看最新状态。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <h3 className="mt-6 font-semibold">管理员账号管理</h3>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              value={newAdminLabel}
              onChange={(e) => setNewAdminLabel(e.target.value)}
              placeholder="新管理员名称，如 一级管理员06"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2 outline-none focus:border-violet-500"
            />
            <select
              value={newAdminLevel}
              onChange={(e) => setNewAdminLevel(Number(e.target.value) as 1 | 2)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2"
            >
              <option value={1}>一级（审核歌曲 + 下载）</option>
              <option value={2}>二级（全部权限）</option>
            </select>
            <button
              onClick={async () => {
                await manageAction(
                  { action: 'create', label: newAdminLabel.trim(), level: newAdminLevel },
                  '已创建新管理员并生成 Token',
                  true
                );
                setNewAdminLabel('');
              }}
              disabled={!newAdminLabel.trim() || captchaPending}
              className="rounded-xl bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
            >
              新建并生成 Token
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="p-2">名称</th>
                  <th className="p-2">层级</th>
                  <th className="p-2">状态</th>
                  <th className="p-2">已授权 IP / 待确认</th>
                  <th className="p-2">最近使用 / IP</th>
                  <th className="p-2">操作</th>
                </tr>
              </thead>
              <tbody>
                {(managed?.admins || []).map((a) => (
                  <tr key={a.id} className="border-t border-slate-200">
                    <td className="p-2 font-medium">
                      {a.label}
                      {a.isMaster && (
                        <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] text-amber-700">
                          总控
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-xs">
                      {a.level === 2 ? (
                        <span className="text-amber-700">二级</span>
                      ) : (
                        <span className="text-cyan-700">一级</span>
                      )}
                    </td>
                    <td className="p-2 text-xs">
                      {a.enabled ? (
                        <span className="text-emerald-700">启用</span>
                      ) : (
                        <span className="text-rose-700">已停用</span>
                      )}
                    </td>
                    <td className="p-2 text-xs text-slate-500">
                      {(a.approvedIps || []).length} 个 / {a.pendingIps || 0} 个
                      {(a.approvedIps || []).length > 0 && (
                        <div className="font-mono text-[11px] text-slate-500">
                          {(a.approvedIps || []).map((x) => x.ip).join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="p-2 text-xs text-slate-500">
                      {fmtDate(a.lastUsedAt)} · {a.lastIp || '-'}
                    </td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-1">
                        {!a.isMaster && (
                          <>
                            <button
                              onClick={() =>
                                manageAction(
                                  { action: 'update', id: a.id, enabled: !a.enabled },
                                  a.enabled ? `已停用 ${a.label}` : `已启用 ${a.label}`
                                )
                              }
                              disabled={captchaPending}
                              className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-900 disabled:opacity-40"
                            >
                              {a.enabled ? '停用' : '启用'}
                            </button>
                            <button
                              onClick={() =>
                                manageAction(
                                  { action: 'rotate', id: a.id },
                                  `已重置 ${a.label} 的 Token`,
                                  true
                                )
                              }
                              disabled={captchaPending}
                              className="rounded border border-cyan-200 px-2 py-1 text-xs text-cyan-700 disabled:opacity-40"
                            >
                              重置 Token
                            </button>
                            <button
                              onClick={() =>
                                manageAction(
                                  { action: 'delete', id: a.id },
                                  `已删除 ${a.label}`
                                )
                              }
                              disabled={captchaPending}
                              className="rounded border border-rose-200 px-2 py-1 text-xs text-rose-700 disabled:opacity-40"
                            >
                              删除
                            </button>
                          </>
                        )}
                        {a.isMaster && (
                          <span className="text-xs text-slate-500">主账号受保护</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {(managed?.admins || []).length === 0 && (
                  <tr>
                    <td className="p-4 text-slate-500" colSpan={6}>
                      暂无数据，点击“刷新管理员与审批列表”加载。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}

function fmtDate(value?: string | Date | null) {
  if (!value) return '-';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('zh-CN', { hour12: false });
}