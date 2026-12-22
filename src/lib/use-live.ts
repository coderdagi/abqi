import { useEffect, useState } from 'react'
import { apiGet } from '@/lib/api'

/**
 * Mounts a live API read with a seed fallback.
 *
 * - First render always shows `seed` (instant paint, tests unaffected).
 * - If the API answers, state swaps to the live rows.
 * - If the API is down / unreachable, the seed stays — the page keeps working
 *   exactly as it did in the mock-only preview.
 *
 *   const bookings = useLive('/bookings', seedBookings)
 */
export function useLive<T>(path: string, seed: T): T {
  const [data, setData] = useState<T>(seed)

  useEffect(() => {
    let cancelled = false
    apiGet<T>(path)
      .then((rows) => {
        if (!cancelled) setData(rows)
      })
      .catch(() => {
        /* API offline — keep the seed */
      })
    return () => {
      cancelled = true
    }
    // `seed` intentionally excluded: pages pass module-level seeds.
  }, [path])

  return data
}
