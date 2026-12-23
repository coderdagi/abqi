import { toast } from 'sonner'
import { DEMO_MODE } from '@/lib/runtime-config'

/**
 * Runs a write against the optional Express API.
 *
 * A failed write is a failed write: network errors, 5xx, and an
 * unconfigured API all rethrow so the caller shows a real error toast.
 * The old behaviour — turning those into a "(preview)" success — only
 * happens in explicit demo mode (`VITE_DEMO_MODE=true`, never production),
 * where `onOffline` runs and the demo banner is visible.
 */
export async function mutate<T>(
  run: () => Promise<T>,
  onOffline: () => void
): Promise<T | null> {
  try {
    return await run()
  } catch (err) {
    if (!DEMO_MODE) throw err
    onOffline()
    return null
  }
}


/**
 * For actions that are not wired to a real backend yet: in demo mode they
 * confirm as demo actions; in production they say so honestly instead of
 * claiming success.
 */
export function demoOnlyAction(message: string) {
  if (DEMO_MODE) {
    toast.success(`${message} (demo)`)
  } else {
    toast.error(
      'This action is not available yet — nothing was saved. Email help@abqi.et if you need help.'
    )
  }
}
