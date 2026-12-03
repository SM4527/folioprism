'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { DriftResult } from '@/lib/engine/drift';

export interface DriftData {
  asOf: string;
  priceTime: string | null;
  /** Equity look-through coverage; null when no stocks are held. */
  coveragePct: string | null;
  bandMode: 'absolute' | 'relative';
  rules: DriftResult[];
}

/** Fetch /api/drift on mount and whenever `key` changes (a new analysis) or refresh() is called; only the latest response is applied. */
export function useDrift(key: unknown) {
  const [drift, setDrift] = useState<DriftData | null>(null);
  const seq = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++seq.current;
    const res = await fetch('/api/drift').catch(() => null);
    const next: DriftData | null = res?.ok ? await res.json().catch(() => null) : null;
    if (id === seq.current && next) setDrift(next);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh, key]);

  return { drift, refresh };
}
