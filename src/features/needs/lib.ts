import type { LearningNeed } from '@/stores/needs-store'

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

export function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return `${Math.floor(days / 30)}mo ago`
}

export function expiryLabel(iso: string) {
  const diff = new Date(iso).getTime() - Date.now()
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000))
  if (days < 0) return 'Expired'
  if (days === 0) return 'Closes today'
  if (days === 1) return '1 day left'
  return `${days} days left`
}
