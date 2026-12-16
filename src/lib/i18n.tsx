import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { am } from '@/locales/am'
import { en } from '@/locales/en'

export type Lang = 'en' | 'am'

const DICTS: Record<Lang, Record<string, string>> = { en, am }
const STORAGE_KEY = 'abki_lang'

function readInitial(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored === 'en' || stored === 'am') return stored
  } catch {
    // localStorage unavailable — fall back to English
  }
  return 'en'
}

type I18nValue = {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: string) => string
}

const I18nContext = createContext<I18nValue>({
  lang: 'en',
  setLang: () => undefined,
  t: (key) => key,
})

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readInitial)

  const setLang = useCallback((next: Lang) => {
    setLangState(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
      document.documentElement.lang = next
    } catch {
      // ignore storage failures
    }
  }, [])

  const t = useCallback(
    (key: string) => DICTS[lang][key] ?? DICTS.en[key] ?? key,
    [lang]
  )

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  return useContext(I18nContext)
}
