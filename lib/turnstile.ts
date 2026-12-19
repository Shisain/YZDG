import https from 'node:https';
import { BusinessError } from './api';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const TIMEOUT_MS = 8000;

declare global {
  // eslint-disable-next-line no-var
  var __turnstileWarned: boolean | undefined;
}

type SiteverifyResponse = {
  success?: boolean;
  'error-codes'?: string[];
};

/**
 * 只有同时配置了站点密钥与服务端密钥才启用校验；
 * 未配置时跳过，仅打印一次告警，方便本地开发。
 */
export function isTurnstileEnabled() {
  return Boolean(
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY &&
      process.env.TURNSTILE_SECRET_KEY
  );
}

/**
 * 用 node:https 直接发请求并强制 IPv4。
 * 某些内网/运营商网络 IPv6 不通，Node 的 fetch 会先连 AAAA 记录导致
 * 连接超时（UND_ERR_CONNECT_TIMEOUT），这里绕开该问题。
 */
function postForm(url: string, body: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const req = https.request(
      {
        hostname: target.hostname,
        path: `${target.pathname}${target.search}`,
        method: 'POST',
        family: 4,
        timeout: TIMEOUT_MS,
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk as Buffer));
        res.on('end', () =>
          resolve(Buffer.concat(chunks).toString('utf8'))
        );
      }
    );

    req.on('timeout', () => req.destroy(new Error('siteverify timeout')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function requestSiteverify(body: string) {
  try {
    return await postForm(VERIFY_URL, body);
  } catch (error) {
    console.warn('[turnstile] 首次校验请求失败，重试一次', error);
    return await postForm(VERIFY_URL, body);
  }
}

export async function verifyTurnstile(
  token: string | null | undefined,
  ip?: string
) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const secret = process.env.TURNSTILE_SECRET_KEY;

  if (!secret) {
    if (!globalThis.__turnstileWarned) {
      globalThis.__turnstileWarned = true;
      console.warn(
        '[turnstile] 未配置 TURNSTILE_SECRET_KEY，人机验证已跳过'
      );
    }
    return { ok: true, skipped: true };
  }

  // 服务端配了密钥但前端没拿到 site key：属于构建期配置缺失，直接失败而不是静默放行
  if (!siteKey) {
    throw new BusinessError(
      '人机验证配置不完整：请在 .env 配置 NEXT_PUBLIC_TURNSTILE_SITE_KEY 后重新构建',
      'TURNSTILE_MISCONFIGURED',
      500
    );
  }

  if (!token) {
    throw new BusinessError('请先完成人机验证', 'TURNSTILE_REQUIRED', 400);
  }

  const form = new URLSearchParams();
  form.set('secret', secret);
  form.set('response', token);
  if (ip && ip !== 'unknown') form.set('remoteip', ip);

  let data: SiteverifyResponse | null = null;

  try {
    const text = await requestSiteverify(form.toString());
    data = JSON.parse(text) as SiteverifyResponse;
  } catch (error) {
    console.error('[turnstile] 校验请求失败', error);
    throw new BusinessError(
      '人机验证服务暂时不可用，请稍后重试',
      'TURNSTILE_UNAVAILABLE',
      503
    );
  }

  if (data?.success !== true) {
    console.warn('[turnstile] 校验未通过', data?.['error-codes']);
    throw new BusinessError('人机验证未通过，请重新验证', 'TURNSTILE_FAILED', 400);
  }

  return { ok: true, skipped: false };
}
