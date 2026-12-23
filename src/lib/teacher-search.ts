/**
 * Directory search/filter/sort logic (Phase 4) — pure and unit-tested so
 * the public /discover page and the signed-in directory stay consistent:
 * both render `TeachersDirectory`, which delegates filtering here.
 */
import { levelBands, type LevelBandId } from './catalog'
import type { Teacher, TeacherCategory } from './teachers'

export type TeacherSortKey =
  | 'rating'
  | 'price_low'
  | 'price_high'
  | 'reviews'
  | 'experience'

export type PriceBandId = 'any' | 'under_500' | '500_1000' | 'over_1000'

export interface TeacherFilters {
  query?: string
  subject?: string // 'all' or a subject name
  area?: string // 'all' or an area name
  format?: string // 'all' | 'online' | 'in_person'
  category?: TeacherCategory | 'all'
  level?: LevelBandId | 'all'
  language?: string // 'all' or a language name (case-insensitive)
  priceBand?: PriceBandId
  verifiedOnly?: boolean
  /** Only teachers with availability windows. Ignored when
   * `availableTeacherIds` is null (tables not applied yet). */
  hasAvailability?: boolean
  availableTeacherIds?: Set<string> | null
  sort?: TeacherSortKey
}

/** Does a teacher's free-text grades field cover a level band?
 * Handles "Grades 5–8", "Grade 9", "5, 6, 7" and adult/trainee wording. */
export function teacherMatchesLevel(
  teacher: Pick<Teacher, 'grades' | 'category'>,
  level: LevelBandId
): boolean {
  const gradesText = (teacher.grades ?? '').toLowerCase()
  if (level === 'adult') {
    return (
      teacher.category === 'training' ||
      /adult|trainee|professional|university|college/.test(gradesText)
    )
  }
  const band = levelBands.find((item) => item.id === level)
  if (!band) return true
  const numbers = gradesText.match(/\d{1,2}/g)?.map(Number) ?? []
  if (numbers.length === 0) return false
  // A range like "5–8" mentions only its endpoints; expand min..max.
  const min = Math.min(...numbers)
  const max = Math.max(...numbers)
  return band.grades.some((grade) => grade >= min && grade <= max)
}

export function teacherMatchesPriceBand(
  priceEtb: number,
  band: PriceBandId
): boolean {
  switch (band) {
    case 'under_500':
      return priceEtb > 0 && priceEtb < 500
    case '500_1000':
      return priceEtb >= 500 && priceEtb <= 1000
    case 'over_1000':
      return priceEtb > 1000
    default:
      return true
  }
}

export function filterTeachers(
  teachers: Teacher[],
  filters: TeacherFilters
): Teacher[] {
  const query = (filters.query ?? '').trim().toLowerCase()
  const language = (filters.language ?? 'all').toLowerCase()
  const filtered = teachers.filter((teacher) => {
    if (
      query &&
      !teacher.name.toLowerCase().includes(query) &&
      !teacher.subjects.some((subject) =>
        subject.toLowerCase().includes(query)
      ) &&
      !(teacher.headline ?? '').toLowerCase().includes(query)
    ) {
      return false
    }
    if (
      filters.subject &&
      filters.subject !== 'all' &&
      !teacher.subjects.includes(filters.subject)
    ) {
      return false
    }
    if (filters.area && filters.area !== 'all' && teacher.area !== filters.area) {
      return false
    }
    if (filters.format === 'online' && !teacher.online) return false
    if (filters.format === 'in_person' && !teacher.inPerson) return false
    if (
      filters.category &&
      filters.category !== 'all' &&
      teacher.category !== filters.category
    ) {
      return false
    }
    if (
      filters.level &&
      filters.level !== 'all' &&
      !teacherMatchesLevel(teacher, filters.level)
    ) {
      return false
    }
    if (
      language !== 'all' &&
      !teacher.languages.some((item) => item.toLowerCase() === language)
    ) {
      return false
    }
    if (
      filters.priceBand &&
      !teacherMatchesPriceBand(teacher.priceEtb, filters.priceBand)
    ) {
      return false
    }
    if (filters.verifiedOnly && !teacher.verified) return false
    if (
      filters.hasAvailability &&
      filters.availableTeacherIds &&
      !filters.availableTeacherIds.has(teacher.id)
    ) {
      return false
    }
    return true
  })

  const sort = filters.sort ?? 'rating'
  return [...filtered].sort((a, b) => {
    switch (sort) {
      case 'price_low':
        return a.priceEtb - b.priceEtb
      case 'price_high':
        return b.priceEtb - a.priceEtb
      case 'reviews':
        return b.reviews - a.reviews || b.rating - a.rating
      case 'experience':
        return (b.experienceYears ?? -1) - (a.experienceYears ?? -1)
      default:
        // Verified first, then rating, then review count. New teachers
        // (0 reviews) keep the "New" badge in the UI, never a fake 0.0.
        return (
          Number(b.verified) - Number(a.verified) ||
          b.rating - a.rating ||
          b.reviews - a.reviews
        )
    }
  })
}

/** Distinct languages present in the directory, for the language filter. */
export function directoryLanguages(teachers: Teacher[]): string[] {
  const seen = new Map<string, string>()
  for (const teacher of teachers) {
    for (const language of teacher.languages) {
      const trimmed = language.trim()
      if (trimmed) seen.set(trimmed.toLowerCase(), trimmed)
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b))
}
