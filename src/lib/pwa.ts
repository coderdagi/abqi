import { useCallback, useEffect, useState } from 'react'

/**
 * Installability helpers.
 *
 * Chrome/Edge/Samsung fire `beforeinstallprompt`, which we keep for a custom
 * button. iOS never fires it — Safari only offers "Share → Add to Home
 * Screen" — so the UI falls back to written steps there. Both paths end with
 * the same outcome: Abki on the home screen, opened full-screen.
 */

export type InstallPlatform =
  'android' | 'ios' | 'ipados' | 'desktop' | 'elsewhere'

/** The event Chrome hands over so we can open the native install sheet. */
export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

const DISMISS_KEY = 'abki_install_dismissed'

/** Fired by any "Install the app" button to open the steps sheet. */
export const INSTALL_EVENT = 'abki:install'

export function openInstallSteps() {
  window.dispatchEvent(new CustomEvent(INSTALL_EVENT))
}
const SNOOZE_DAYS = 10

export function detectPlatform(): InstallPlatform {
  if (typeof navigator === 'undefined') return 'elsewhere'
  const ua = navigator.userAgent
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  if (/iPhone|iPod/.test(ua)) return 'ios'
  if (/iPad/.test(ua) || touchMac) return 'ipados'
  if (/Android/.test(ua)) return 'android'
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return 'desktop'
  return 'elsewhere'
}

/** Instagram, Facebook, TikTok and friends cannot install a PWA. */
export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Twitter|; wv\)/i.test(
    navigator.userAgent
  )
}

export function isIosBrowserNotSafari(): boolean {
  if (typeof navigator === 'undefined') return false
  const platform = detectPlatform()
  if (platform !== 'ios' && platform !== 'ipados') return false
  const ua = navigator.userAgent
  // CriOS = Chrome, FxiOS = Firefox, EdgiOS = Edge, OPiOS = Opera
  return /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua)
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone = (window.navigator as { standalone?: boolean })
    .standalone
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    window.matchMedia?.('(display-mode: fullscreen)').matches === true ||
    iosStandalone === true
  )
}

function readDismissed(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY)
    if (!raw) return false
    const at = Number(raw)
    if (!Number.isFinite(at)) return false
    return Date.now() - at < SNOOZE_DAYS * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

export type InstallState = {
  /** Already running as an installed app. */
  installed: boolean
  /** Chrome gave us a prompt we can call. */
  canPrompt: boolean
  platform: InstallPlatform
  inAppBrowser: boolean
  iosNeedsSafari: boolean
  /** The user said "not now" recently. */
  snoozed: boolean
  install: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
  snooze: () => void
}

export function useInstall(): InstallState {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isStandalone)
  const [snoozed, setSnoozed] = useState(readDismissed)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      // Keep the event so our own button can trigger the native sheet later.
      e.preventDefault()
      setEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setEvent(null)
    }
    const media = window.matchMedia?.('(display-mode: standalone)')
    const onChange = () =>
      setInstalled(media?.matches === true || isStandalone())

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    media?.addEventListener?.('change', onChange)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
      media?.removeEventListener?.('change', onChange)
    }
  }, [])

  const install = useCallback(async () => {
    if (!event) return 'unavailable' as const
    await event.prompt()
    const choice = await event.userChoice
    setEvent(null)
    if (choice?.outcome === 'accepted') setInstalled(true)
    return choice?.outcome ?? 'dismissed'
  }, [event])

  const snooze = useCallback(() => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // storage blocked — the prompt simply comes back after a reload
    }
    setSnoozed(true)
  }, [])

  return {
    installed,
    canPrompt: event !== null,
    platform: detectPlatform(),
    inAppBrowser: isInAppBrowser(),
    iosNeedsSafari: isIosBrowserNotSafari(),
    snoozed,
    install,
    snooze,
  }
}
