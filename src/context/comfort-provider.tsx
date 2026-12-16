import { createContext, useContext, useEffect, useState } from 'react'
import { comfortLevels, type ComfortLevel } from '@/config/comfort-levels'
import { getCookie, setCookie, removeCookie } from '@/lib/cookies'

const COMFORT_COOKIE_NAME = 'comfort_level'
const COMFORT_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year

type ComfortContextType = {
  comfort: ComfortLevel
  setComfort: (comfort: ComfortLevel) => void
  resetComfort: () => void
}

const ComfortContext = createContext<ComfortContextType | null>(null)

export function ComfortProvider({ children }: { children: React.ReactNode }) {
  const [comfort, _setComfort] = useState<ComfortLevel>(() => {
    const saved = getCookie(COMFORT_COOKIE_NAME)
    return comfortLevels.includes(saved as ComfortLevel)
      ? (saved as ComfortLevel)
      : 'standard'
  })

  useEffect(() => {
    const root = document.documentElement
    root.classList.forEach((cls) => {
      if (cls.startsWith('comfort-')) root.classList.remove(cls)
    })
    root.classList.add(`comfort-${comfort}`)
  }, [comfort])

  const setComfort = (level: ComfortLevel) => {
    setCookie(COMFORT_COOKIE_NAME, level, COMFORT_COOKIE_MAX_AGE)
    _setComfort(level)
  }

  const resetComfort = () => {
    removeCookie(COMFORT_COOKIE_NAME)
    _setComfort('standard')
  }

  return (
    <ComfortContext value={{ comfort, setComfort, resetComfort }}>
      {children}
    </ComfortContext>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useComfortLevel = () => {
  const context = useContext(ComfortContext)
  if (!context) {
    throw new Error('useComfortLevel must be used within a ComfortProvider')
  }
  return context
}
