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
  colorScheme?: 'light' | 'dark'
  ready: () => void
  expand: () => void
  close: () => void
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
  return wa && typeof wa.initData === 'string' && wa.initData
    ? wa
    : null
}

export function isTelegramMiniApp(): boolean {
  return telegramWebApp() !== null
}

export function miniAppInitData(): string | null {
  return telegramWebApp()?.initData ?? null
}

/** Expand to full height, match Telegram theme, wire the back button. */
export function initTelegramMiniApp() {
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
      if (window.location.pathname === '/' || window.location.pathname === '/dashboard') {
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
