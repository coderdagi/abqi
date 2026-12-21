import type { LearningNeed } from '@/stores/needs-store'
import { translate } from '@/lib/i18n'

/* Formatting + label helpers                                          */

export const LEVEL_LABEL: Record<LearningNeed['level'], string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
  any: 'Any level',
}

export const FORMAT_LABEL: Record<LearningNeed['format'], string> = {
  online: 'Online',
  'in-person': 'In person',
  both: 'Online & in person',
}

const TINTS = [
  'bg-tint-lilac text-brand',
  'bg-tint-peach text-on-tint',
  'bg-tint-mint text-success',
  'bg-tint-butter text-warning',
  'bg-tint-sky text-brand',
  'bg-tint-blush text-on-tint',
]

export function tintFor(seed: string) {
  let hash = 0
  for (let i = 0; i < seed.length; i++)
    hash = (hash + seed.charCodeAt(i)) % TINTS.length
  return TINTS[hash]
}

export function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

/**
 * `t` is optional so plain data helpers stay usable outside React; without it
 * the English source strings are used via the i18n translator.
 */
type Translate = (key: string, vars?: Record<string, string | number>) => string

const english: Translate = (key, vars) => translate('en', key, vars)

export function relativeTime(iso: string, t: Translate = english) {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return t('time.now')
  if (minutes < 60) return t('time.minutes', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('time.hours', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 30) return t('time.days', { count: days })
  return t('time.months', { count: Math.floor(days / 30) })
}

export function expiryLabel(iso: string, t: Translate = english) {
  const diff = new Date(iso).getTime() - Date.now()
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000))
  if (days < 0) return t('time.expired')
  if (days === 0) return t('time.closes_today')
  if (days === 1) return t('time.day_left')
  return t('time.days_left', { count: days })
}
