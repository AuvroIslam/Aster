'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * State that survives a reload, kept in this browser's localStorage.
 *
 * Careers and Community are demos without a backend of their own yet, so what
 * a learner posts or applies for lives here. `ready` is false until the stored
 * value has been read, so pages render nothing time- or data-dependent during
 * server rendering and never mismatch on hydration.
 */
export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setValue(JSON.parse(raw) as T);
    } catch {
      /* Corrupt or blocked storage: start from the initial value. */
    }
    setReady(true);
  }, [key]);

  const update = useCallback(
    (next: T | ((previous: T) => T)) => {
      setValue((previous) => {
        const resolved =
          typeof next === 'function' ? (next as (p: T) => T)(previous) : next;
        try {
          localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          /* Private window: the change still holds for this visit. */
        }
        return resolved;
      });
    },
    [key]
  );

  return [value, update, ready] as const;
}

/** "3 hours ago", "2 days ago" — or the Bangla equivalent. */
export function timeAgo(timestamp: number, lang: 'en' | 'bn' = 'en') {
  const minutes = Math.max(1, Math.round((Date.now() - timestamp) / 60_000));
  const bnDigits = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  const units: [number, string, string, string][] = [
    [60 * 24 * 30, 'month', 'months', 'মাস'],
    [60 * 24 * 7, 'week', 'weeks', 'সপ্তাহ'],
    [60 * 24, 'day', 'days', 'দিন'],
    [60, 'hour', 'hours', 'ঘণ্টা'],
    [1, 'minute', 'minutes', 'মিনিট'],
  ];
  for (const [size, one, many, bn] of units) {
    if (minutes >= size) {
      const n = Math.floor(minutes / size);
      return lang === 'bn' ? `${bnDigits(n)} ${bn} আগে` : `${n} ${n === 1 ? one : many} ago`;
    }
  }
  return lang === 'bn' ? 'এইমাত্র' : 'just now';
}
