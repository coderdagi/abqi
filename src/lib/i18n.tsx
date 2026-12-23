import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import { en } from '@/locales/en'

/**
 * Interface languages.
 *
 * English is the source of truth: every key exists there, and a test asserts
 * that the other five dictionaries carry the same keys with no blanks. `dir`
 * drives the whole layout — the app is written with logical spacing utilities
 * (`ps-*`, `me-*`, `start-*`), so Arabic mirrors without a second stylesheet.
 */
export const LANGS = [
  { code: 'en', name: 'English', native: 'English', dir: 'ltr' },
  { code: 'am', name: 'Amharic', native: 'አማርኛ', dir: 'ltr' },
  { code: 'om', name: 'Oromo', native: 'Afaan Oromoo', dir: 'ltr' },
  { code: 'fr', name: 'French', native: 'Français', dir: 'ltr' },
  { code: 'es', name: 'Spanish', native: 'Español', dir: 'ltr' },
  { code: 'ar', name: 'Arabic', native: 'العربية', dir: 'rtl' },
] as const

export type Lang = (typeof LANGS)[number]['code']
export type LangDirection = 'ltr' | 'rtl'

/**
 * Loaded dictionaries. English ships in the main bundle as the fallback;
 * the other five (~200 KB of source) are lazy-loaded per locale via
 * dynamic import (Phase 4 performance) and cached here. Until a locale
 * finishes loading, `translate` falls back to English — never to a raw key
 * for a string that exists in English.
 */
export const DICTS: Partial<Record<Lang, Record<string, string>>> = { en }

const LOADERS: Record<Exclude<Lang, 'en'>, () => Promise<Record<string, string>>> = {
  am: () => import('@/locales/am').then((module) => module.am),
  om: () => import('@/locales/om').then((module) => module.om),
  fr: () => import('@/locales/fr').then((module) => module.fr),
  es: () => import('@/locales/es').then((module) => module.es),
  ar: () => import('@/locales/ar').then((module) => module.ar),
}

const loading = new Map<Lang, Promise<Record<string, string>>>()

/** Load (once) and cache a locale dictionary. Resolves to English on failure. */
export function loadDict(lang: Lang): Promise<Record<string, string>> {
  const cached = DICTS[lang]
  if (cached) return Promise.resolve(cached)
  const pending = loading.get(lang)
  if (pending) return pending
  const promise = LOADERS[lang as Exclude<Lang, 'en'>]()
    .then((dict) => {
      DICTS[lang] = dict
      return dict
    })
    .catch(() => en)
    .finally(() => loading.delete(lang))
  loading.set(lang, promise)
  return promise
}

export const LANG_CODES = LANGS.map((lang) => lang.code) as Lang[]

/**
 * BCP-47 locales used for dates, numbers and currency. `om-ET` renders
 * weekday/month names in Afaan Oromoo, `am-ET` in Amharic, `ar` in Arabic.
 */
export const LOCALES: Record<Lang, string> = {
  en: 'en-GB',
  am: 'am-ET',
  om: 'om-ET',
  fr: 'fr-FR',
  es: 'es-ES',
  ar: 'ar-EG',
}

export function localeFor(lang: Lang) {
  return LOCALES[lang] ?? 'en-GB'
}

export function formatDate(
  value: string | number | Date,
  lang: Lang,
  options: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }
) {
  const date = value instanceof Date ? value : new Date(value)
  try {
    return new Intl.DateTimeFormat(localeFor(lang), options).format(date)
  } catch {
    return date.toLocaleDateString()
  }
}

export function formatTime(
  value: string | number | Date,
  lang: Lang,
  options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
  }
) {
  const date = value instanceof Date ? value : new Date(value)
  try {
    return new Intl.DateTimeFormat(localeFor(lang), options).format(date)
  } catch {
    return date.toLocaleTimeString()
  }
}

export function formatNumber(value: number, lang: Lang) {
  try {
    return new Intl.NumberFormat(localeFor(lang)).format(value)
  } catch {
    return String(value)
  }
}

const STORAGE_KEY = 'abqi_lang'

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && LANG_CODES.includes(value as Lang)
}

export function directionFor(lang: Lang): LangDirection {
  return LANGS.find((item) => item.code === lang)?.dir ?? 'ltr'
}

export function nativeName(lang: Lang) {
  return LANGS.find((item) => item.code === lang)?.native ?? lang
}

/** `{count}` style placeholders. */
function interpolate(template: string, vars?: Record<string, string | number>) {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match
  )
}

export function translate(
  lang: Lang,
  key: string,
  vars?: Record<string, string | number>
) {
  const value = DICTS[lang]?.[key] ?? en[key] ?? key
  return interpolate(value, vars)
}

function readStored(): Lang | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return isLang(stored) ? stored : null
  } catch {
    return null
  }
}

/** `?lang=am` — a shareable link that opens the app in a given language. */
function readFromUrl(): Lang | null {
  if (typeof window === 'undefined') return null
  try {
    const value = new URLSearchParams(window.location.search).get('lang')
    return isLang(value) ? value : null
  } catch {
    return null
  }
}

/** First supported language the browser asks for, else English. */
function detectLang(): Lang {
  const fromUrl = readFromUrl()
  if (fromUrl) return fromUrl
  const stored = readStored()
  if (stored) return stored
  try {
    const candidates = [navigator.language, ...(navigator.languages ?? [])]
    for (const tag of candidates) {
      const base = tag.split('-')[0]
      if (isLang(base)) return base
    }
  } catch {
    // navigator unavailable (SSR/preview) — English
  }
  return 'en'
}

function applyDocument(lang: Lang) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.lang = lang
  root.dir = directionFor(lang)
}

type I18nValue = {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: string, vars?: Record<string, string | number>) => string
  dir: LangDirection
  isRtl: boolean
}

const I18nContext = createContext<I18nValue>({
  lang: 'en',
  setLang: () => undefined,
  t: (key, vars) => translate('en', key, vars),
  dir: 'ltr',
  isRtl: false,
})

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang)
  const [, setDictVersion] = useState(0)

  // Lazy-load the active locale dictionary; re-render once it arrives.
  useEffect(() => {
    let cancelled = false
    loadDict(lang).then(() => {
      if (!cancelled) setDictVersion((version) => version + 1)
    })
    return () => {
      cancelled = true
    }
  }, [lang])

  // Keep <html lang dir> in sync on first paint and on every switch.
  useEffect(() => {
    applyDocument(lang)
    try {
      localStorage.setItem(STORAGE_KEY, lang)
    } catch {
      // storage unavailable — the choice still holds for this page
    }
    // Drop `?lang=` once it has been applied, so a later switch is not undone
    // by reloading the shared link.
    try {
      const url = new URL(window.location.href)
      if (url.searchParams.has('lang')) {
        url.searchParams.delete('lang')
        window.history.replaceState(window.history.state, '', url)
      }
    } catch {
      // history unavailable — the link simply keeps its parameter
    }
  }, [lang])

  const setLang = useCallback((next: Lang) => {
    if (!isLang(next)) return
    setLangState(next)
    applyDocument(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // storage unavailable — the switch still works for this session
    }
  }, [])

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) =>
      translate(lang, key, vars),
    [lang]
  )

  const dir = directionFor(lang)
  const value = useMemo(
    () => ({ lang, setLang, t, dir, isRtl: dir === 'rtl' }),
    [lang, setLang, t, dir]
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  return useContext(I18nContext)
}
