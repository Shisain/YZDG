'use client';

import { createElement, useEffect, useState } from 'react';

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
    return createElement('img', {
      src,
      alt: '',
      loading: 'lazy',
      referrerPolicy: 'no-referrer',
      onError: () => setFailed(true),
      className: `${className} shrink-0 rounded-lg object-cover`,
    });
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
