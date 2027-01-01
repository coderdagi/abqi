import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { fetchLatestVersion, isNewerBuild } from '@/lib/version'
import { Button } from '@/components/ui/button'

/**
 * "A new Abqi is ready" prompt.
 *
 * Two signals, either one shows the banner:
 *  1. A new service worker finished installing and is waiting
 *     (public/sw.js no longer skipWaiting()s on its own).
 *  2. /version.json reports a different build than this tab is
 *     running (covers browsers/PWAs where the SW check lags).
 *
 * Update now: tell the waiting worker to take over, then reload on
 * controllerchange; with no waiting worker, a plain reload fetches
 * the new build (navigations are network-first in the SW).
 * Later: snooze for this tab session only — never nag on a loop,
 * checks are throttled (mount, tab visible again, back online,
 * every 30 minutes).
 */
export function UpdatePrompt() {
  const [ready, setReady] = useState(false)
  const [updating, setUpdating] = useState(false)
  const waitingWorker = useRef<ServiceWorker | null>(null)
  const lastCheck = useRef(0)
  const snoozed = useRef(false)

  const show = useCallback(() => {
    if (!snoozed.current) setReady(true)
  }, [])

  const checkVersion = useCallback(async () => {
    const now = Date.now()
    if (now - lastCheck.current < 5 * 60 * 1000) return
    lastCheck.current = now
    if (isNewerBuild(await fetchLatestVersion())) show()
  }, [show])

  useEffect(() => {
    let registration: ServiceWorkerRegistration | null = null
    let disposed = false

    const watchWorker = (worker: ServiceWorker | null) => {
      if (!worker) return
      worker.addEventListener('statechange', () => {
        // Installed + an existing controller = an update is waiting.
        if (
          worker.state === 'installed' &&
          navigator.serviceWorker.controller
        ) {
          waitingWorker.current = worker
          show()
        }
      })
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (disposed || !reg) return
          registration = reg
          if (reg.waiting && navigator.serviceWorker.controller) {
            waitingWorker.current = reg.waiting
            show()
          }
          reg.addEventListener('updatefound', () => watchWorker(reg.installing))
          void reg.update().catch(() => {})
        })
        .catch(() => {})
    }

    void checkVersion()
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkVersion()
        void registration?.update().catch(() => {})
      }
    }
    const onOnline = () => void checkVersion()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    const timer = window.setInterval(() => void checkVersion(), 30 * 60 * 1000)
    return () => {
      disposed = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
      window.clearInterval(timer)
    }
  }, [checkVersion, show])

  function updateNow() {
    setUpdating(true)
    const worker = waitingWorker.current
    if (worker && 'serviceWorker' in navigator) {
      let reloaded = false
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloaded) return
        reloaded = true
        window.location.reload()
      })
      worker.postMessage({ type: 'SKIP_WAITING' })
      // Safety net if controllerchange never fires.
      window.setTimeout(() => {
        if (!reloaded) window.location.reload()
      }, 3000)
    } else {
      window.location.reload()
    }
  }

  if (!ready) return null
  return (
    <div
      role='status'
      className='fixed inset-x-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md pop-in items-center gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-float sm:inset-x-auto sm:right-6 sm:bottom-6 sm:mx-0'
    >
      <span className='grid size-10 shrink-0 place-items-center rounded-full bg-tint-lilac text-brand'>
        <RefreshCw
          className={updating ? 'size-5 animate-spin' : 'size-5'}
          aria-hidden
        />
      </span>
      <div className='min-w-0 flex-1'>
        <p className='text-sm font-semibold'>A new Abqi is ready</p>
        <p className='text-xs text-muted-foreground'>
          Update now for the latest fixes — takes a second.
        </p>
      </div>
      <Button
        type='button'
        size='sm'
        className='min-h-11 shrink-0'
        disabled={updating}
        aria-busy={updating}
        onClick={updateNow}
      >
        {updating ? 'Updating…' : 'Update now'}
      </Button>
      <button
        type='button'
        aria-label='Later'
        className='grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
        onClick={() => {
          snoozed.current = true
          setReady(false)
        }}
      >
        <X className='size-4' aria-hidden />
      </button>
    </div>
  )
}
