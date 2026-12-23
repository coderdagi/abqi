import { useCallback, useEffect, useState } from 'react'
import { apiGet } from '@/lib/api'
import { DEMO_MODE } from '@/lib/runtime-config'

/**
 * Live API read with honest states (Phase 3 — no silent fake fallback).
 *
 * - `ready`   live rows loaded.
 * - `loading` first fetch in flight (data is empty, not seed).
 * - `error`   API not configured / unreachable / 5xx: data stays empty and
 *             the screen shows `LiveDataNotice` with retry.
 * - `demo`    explicit demo mode (`VITE_DEMO_MODE=true`, never production):
 *             seed rows are shown and labeled as demo data.
 */
export type LiveStatus = 'loading' | 'ready' | 'error' | 'demo'

export interface LiveState<T> {
  data: T
  status: LiveStatus
  retry: () => void
}

function emptyLike<T>(seed: T): T {
  return (Array.isArray(seed) ? [] : seed) as T
}

export function useLiveState<T>(path: string, seed: T): LiveState<T> {
  const [data, setData] = useState<T>(() => (DEMO_MODE ? seed : emptyLike(seed)))
  const [status, setStatus] = useState<LiveStatus>(DEMO_MODE ? 'demo' : 'loading')
  const [tick, setTick] = useState(0)
  const retry = useCallback(() => setTick((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    apiGet<T>(path)
      .then((rows) => {
        if (cancelled) return
        setData(rows)
        setStatus('ready')
      })
      .catch(() => {
        if (cancelled) return
        if (DEMO_MODE) {
          setData(seed)
          setStatus('demo')
        } else {
          setData(emptyLike(seed))
          setStatus('error')
        }
      })
    return () => {
      cancelled = true
    }
    // `seed` intentionally excluded: pages pass module-level seeds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, tick])

  return { data, status, retry }
}

/**
 * Back-compat wrapper returning only rows. Prefer `useLiveState` so the
 * screen can show the honest unavailable/demo notice.
 */
export function useLive<T>(path: string, seed: T): T {
  return useLiveState(path, seed).data
}
