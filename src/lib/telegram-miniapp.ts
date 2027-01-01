/**
 * Telegram Mini App (WebApp) integration.
 * When Abqi is opened inside Telegram (menu button, bot web_app button or
 * notification button), window.Telegram.WebApp carries signed initData.
 * The server (telegram-auth) validates it — the client never trusts
 * initDataUnsafe for identity. Outside Telegram everything is a no-op and
 * the website works exactly as before.
 */
interface TelegramWebApp {
  initData: string
  initDataUnsafe?: { start_param?: string }
  colorScheme?: 'light' | 'dark'
  ready: () => void
  expand: () => void
  close: () => void
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void
  setHeaderColor?: (color: string) => void
  setBackgroundColor?: (color: string) => void
  BackButton: {
    show: () => void
    hide: () => void
    onClick: (cb: () => void) => void
    offClick: (cb: () => void) => void
  }
  onEvent?: (event: string, cb: () => void) => void
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp }
  }
}

export function telegramWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null
  const wa = window.Telegram?.WebApp
  return wa && typeof wa.initData === 'string' && wa.initData ? wa : null
}

export function isTelegramMiniApp(): boolean {
  return telegramWebApp() !== null
}

export function miniAppInitData(): string | null {
  return telegramWebApp()?.initData ?? null
}

/**
 * Open a URL in the device browser from inside the Mini App. Google
 * OAuth refuses embedded WebViews, so Google sign-in must leave the
 * Mini App this way (Telegram opens a browser/Custom Tab, where Google
 * sign-in is allowed) and finish on abqi.org.et/sign-in.
 */
export function openExternalFromMiniApp(url: string): boolean {
  const wa = telegramWebApp()
  if (!wa?.openLink) return false
  wa.openLink(url)
  return true
}

/**
 * All Telegram links open this Mini App on @Abqibot. Group buttons use
 * https://t.me/Abqibot?startapp=<slug>; Telegram passes the slug as
 * start_param. Map it back to an app path (detail paths are p-<base64url>).
 */
const START_PARAM_PATHS: Record<string, string> = {
  home: '/',
  teachers: '/teachers',
  ads: '/ads',
  bookings: '/bookings',
  lessons: '/my-lessons',
  help: '/help-center',
  dashboard: '/dashboard',
  payments: '/payments',
  admin_payments: '/admin/payments',
  admin: '/admin',
  admin_telegram: '/admin/telegram',
  notifications: '/notifications',
  messages: '/messages',
  reviews: '/reviews',
  in_person: '/in-person',
  sign_in: '/sign-in',
  verification: '/teacher-verification',
  settings_notifications: '/settings/notifications',
}

export function startParamToPath(
  param: string | null | undefined
): string | null {
  if (!param || !/^[A-Za-z0-9_-]{1,512}$/.test(param)) return null
  if (START_PARAM_PATHS[param]) return START_PARAM_PATHS[param]
  if (param.startsWith('p-')) {
    try {
      const b64 = param.slice(2).replace(/-/g, '+').replace(/_/g, '/')
      const path = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
      // Only same-app paths, never an external/open-redirect target.
      if (/^\/[A-Za-z0-9/_-]*$/.test(path) && !path.startsWith('//'))
        return path
    } catch {
      return null
    }
  }
  return null
}

function currentStartParam(): string | null {
  const wa = telegramWebApp()
  if (wa?.initDataUnsafe?.start_param) return wa.initDataUnsafe.start_param
  if (wa?.initData) {
    const fromInit = new URLSearchParams(wa.initData).get('start_param')
    if (fromInit) return fromInit
  }
  const url = new URL(window.location.href)
  return (
    url.searchParams.get('tgWebAppStartParam') ??
    new URLSearchParams(url.hash.replace(/^#/, '')).get('tgWebAppStartParam')
  )
}

/** Route a startapp deep link before the router is created. */
export function applyStartParamRoute() {
  const target = startParamToPath(currentStartParam())
  if (!target || target === window.location.pathname) return
  // Only steer the entry page; never yank a user off a page they opened.
  if (
    window.location.pathname !== '/' &&
    window.location.pathname !== '/dashboard'
  )
    return
  window.history.replaceState(null, '', target)
}

/** Expand to full height, match Telegram theme, wire the back button. */
export function initTelegramMiniApp() {
  applyStartParamRoute()
  const wa = telegramWebApp()
  if (!wa) return
  try {
    wa.ready()
    wa.expand()
    document.documentElement.dataset.telegramMiniApp = 'true'
    const applyTheme = () => {
      const dark = wa.colorScheme === 'dark'
      document.documentElement.classList.toggle('dark', dark)
      wa.setHeaderColor?.(dark ? '#121218' : '#ffffff')
      wa.setBackgroundColor?.(dark ? '#121218' : '#ffffff')
    }
    applyTheme()
    wa.onEvent?.('themeChanged', applyTheme)

    const onBack = () => {
      if (window.history.length > 1) window.history.back()
      else wa.close()
    }
    const syncBack = () => {
      if (
        window.location.pathname === '/' ||
        window.location.pathname === '/dashboard'
      ) {
        wa.BackButton.hide()
      } else {
        wa.BackButton.show()
      }
    }
    wa.BackButton.onClick(onBack)
    syncBack()
    window.addEventListener('popstate', syncBack)
    // SPA navigations do not fire popstate; poll the path cheaply.
    let last = window.location.pathname
    window.setInterval(() => {
      if (window.location.pathname !== last) {
        last = window.location.pathname
        syncBack()
      }
    }, 500)
  } catch {
    // Mini App chrome is best-effort; the app itself must still work.
  }
}
