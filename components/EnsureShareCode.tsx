'use client';

import { useEffect } from 'react';
import { SHARE_CODE } from '@/lib/client-url';

export default function EnsureShareCode() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (SHARE_CODE && !url.searchParams.get('sharecode')) {
      url.searchParams.set('sharecode', SHARE_CODE);
      window.history.replaceState(null, '', url.toString());
    }
  }, []);
  return null;
}
