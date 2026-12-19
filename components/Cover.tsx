'use client';

import { useEffect, useState } from 'react';

/**
 * 封面展示：有可用 URL 时渲染 img，加载失败或没有 URL 时退化为本地生成的渐变方块。
 * 这样即使第三方图床不可达（或被防盗链拦截）也不会出现破图。
 */
function tone(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export default function Cover({
  src,
  title,
  className = 'h-16 w-16',
  textClassName = 'text-lg',
}: {
  src?: string | null;
  title: string;
  className?: string;
  textClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      // 封面来自网易/B站等第三方域名，next/image 需要 remotePatterns 白名单，
      // 且 no-referrer 可以绕过 B 站图床的防盗链判断。
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} shrink-0 rounded-lg object-cover`}
      />
    );
  }

  const hue = tone(title || 'unknown');
  const initial = (title || '?').trim().charAt(0) || '?';

  return (
    <div
      aria-hidden
      className={`${className} flex shrink-0 items-center justify-center rounded-lg`}
      style={{
        backgroundImage: `linear-gradient(135deg, hsl(${hue} 45% 32%), hsl(${
          (hue + 45) % 360
        } 55% 20%))`,
      }}
    >
      <span className={`${textClassName} font-semibold text-white/75`}>
        {initial}
      </span>
    </div>
  );
}
