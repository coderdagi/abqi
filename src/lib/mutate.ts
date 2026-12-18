import { ApiError } from '@/lib/api'

/**
 * Runs a write against the API with the same offline contract as `useLive`:
 *
 * - API answers 4xx  → rethrow (real error, caller shows a toast)
 * - API unreachable  → run `onOffline` (the old "(preview)" toast) and
 *                      return null, so the UI keeps working without a backend
 *
 *   mutate(
 *     () => apiPatch(`/bookings/${id}/status`, { status: 'cancelled' }),
 *     () => toast.success('Request cancelled (preview)'),
 *   )
 */
export async function mutate<T>(
  run: () => Promise<T>,
  onOffline: () => void
): Promise<T | null> {
  try {
    return await run()
  } catch (err) {
    if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
      throw err
    }
    // Network failure or 5xx (backend not running) → preview behaviour.
    onOffline()
    return null
  }
}
