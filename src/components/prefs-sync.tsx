import { useEffect, useRef } from 'react'
import { comfortLevels, type ComfortLevel } from '@/config/comfort-levels'
import { fonts } from '@/config/fonts'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { fetchMe } from '@/lib/me'
import { useComfortLevel } from '@/context/comfort-provider'
import { useFont } from '@/context/font-provider'
import { useTheme } from '@/context/theme-provider'

/**
 * Applies the settings saved on the server (theme, font, text comfort,
 * language) once per signed-in account, so preferences follow the user across
 * devices. Silently does nothing when the API is unreachable or empty.
 */
export function PrefsSync() {
  const email = useAuthStore((s) => s.auth.user?.email)
  const { setTheme } = useTheme()
  const { setFont } = useFont()
  const { setComfort } = useComfortLevel()
  const { setLang } = useI18n()
  const appliedFor = useRef<string | null>(null)

  useEffect(() => {
    if (!email || appliedFor.current === email) return
    let cancelled = false
    fetchMe(email)
      .then((me) => {
        if (cancelled || appliedFor.current === email) return
        appliedFor.current = email
        const prefs = me.prefs as {
          appearance?: { theme?: string; font?: string }
          display?: { comfort?: string }
          language?: string
        }
        if (
          prefs.appearance?.theme === 'light' ||
          prefs.appearance?.theme === 'dark' ||
          prefs.appearance?.theme === 'system'
        ) {
          setTheme(prefs.appearance.theme)
        }
        if (
          typeof prefs.appearance?.font === 'string' &&
          fonts.includes(prefs.appearance.font as (typeof fonts)[number])
        ) {
          setFont(prefs.appearance.font as (typeof fonts)[number])
        }
        if (
          typeof prefs.display?.comfort === 'string' &&
          comfortLevels.includes(prefs.display.comfort as ComfortLevel)
        ) {
          setComfort(prefs.display.comfort as ComfortLevel)
        }
        if (prefs.language === 'en' || prefs.language === 'am') {
          setLang(prefs.language)
        }
      })
      .catch(() => {
        // Offline preview — local cookies already apply.
      })
    return () => {
      cancelled = true
    }
  }, [email, setTheme, setFont, setComfort, setLang])

  return null
}
