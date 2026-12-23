import { describe, expect, it } from 'vitest'
import {
  durationMinutes,
  priceForDuration,
  rangesOverlap,
  slotsForDate,
} from './availability'
import { isBookingConflict } from './bookings'
import { normalizeKind, unreadCount } from './notifications'
import {
  filterTeachers,
  teacherMatchesLevel,
  teacherMatchesPriceBand,
} from './teacher-search'
import type { Teacher } from './teachers'

function teacher(partial: Partial<Teacher>): Teacher {
  return {
    id: 't1',
    name: 'Test Teacher',
    subjects: ['Mathematics'],
    grades: 'Grades 5–8',
    rating: 4.5,
    reviews: 10,
    priceEtb: 600,
    area: 'Bole, Addis Ababa',
    online: true,
    inPerson: false,
    verified: true,
    bio: '',
    freeTimes: [],
    headline: '',
    languages: ['Amharic', 'English'],
    experienceYears: 5,
    qualifications: '',
    certifications: '',
    cvUrl: '',
    introVideoUrl: '',
    category: 'tutoring',
    ...partial,
  }
}

describe('availability slots + duration pricing', () => {
  const windows = [{ weekday: 6, startTime: '09:00', endTime: '12:00' }] // Saturday

  it('generates stepped slots that fit the duration', () => {
    const slots = slotsForDate({
      date: '2026-12-26', // Saturday
      windows,
      minutes: 60,
    })
    expect(slots.map((slot) => slot.startTime)).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
    ])
    expect(slots[0].endTime).toBe('10:00')
  })

  it('excludes booked ranges and exception days (double-booking guard)', () => {
    const slots = slotsForDate({
      date: '2026-12-26',
      windows,
      minutes: 60,
      booked: [{ startTime: '10:00', endTime: '11:00' }],
    })
    expect(slots.map((slot) => slot.startTime)).toEqual(['09:00', '11:00'])
    expect(
      slotsForDate({
        date: '2026-12-26',
        windows,
        minutes: 60,
        exceptions: [
          { date: '2026-12-26', startTime: null, endTime: null, note: '' },
        ],
      })
    ).toEqual([])
    expect(
      rangesOverlap(
        { startTime: '10:00', endTime: '11:00' },
        { startTime: '10:30', endTime: '11:30' }
      )
    ).toBe(true)
    expect(
      rangesOverlap(
        { startTime: '10:00', endTime: '11:00' },
        { startTime: '11:00', endTime: '12:00' }
      )
    ).toBe(false)
  })

  it('prices by duration from the 60-minute rate, nearest 5 ETB', () => {
    expect(priceForDuration(600, 60)).toBe(600)
    expect(priceForDuration(600, 30)).toBe(300)
    expect(priceForDuration(600, 90)).toBe(900)
    expect(priceForDuration(350, 45)).toBe(265)
    expect(priceForDuration(0, 60)).toBe(0)
    expect(durationMinutes('16:00', '17:30')).toBe(90)
    expect(durationMinutes('17:00', '16:00')).toBeNull()
  })

  it('recognizes database overlap conflicts', () => {
    expect(isBookingConflict('bookings_no_overlap: overlaps')).toBe(true)
    expect(
      isBookingConflict('conflicting key value violates exclusion constraint')
    ).toBe(true)
    expect(isBookingConflict('network error')).toBe(false)
  })
})

describe('teacher search filters', () => {
  const teachers = [
    teacher({ id: 'a', name: 'Tutor A', priceEtb: 400 }),
    teacher({
      id: 'b',
      name: 'Trainer B',
      category: 'training',
      subjects: ['Coding'],
      grades: 'Adult trainees',
      priceEtb: 1200,
      languages: ['English'],
      verified: false,
      rating: 5,
      reviews: 2,
    }),
    teacher({
      id: 'c',
      name: 'Tutor C',
      grades: 'Grades 9–12',
      priceEtb: 800,
      languages: ['Afaan Oromo'],
      experienceYears: 12,
    }),
  ]

  it('filters by category (trainer vs teacher)', () => {
    expect(
      filterTeachers(teachers, { category: 'training' }).map((t) => t.id)
    ).toEqual(['b'])
    expect(
      filterTeachers(teachers, { category: 'tutoring' }).map((t) => t.id)
    ).toEqual(['a', 'c'])
  })

  it('filters by level, language and price band', () => {
    expect(teacherMatchesLevel(teachers[0], 'primary')).toBe(true)
    expect(teacherMatchesLevel(teachers[0], 'secondary')).toBe(false)
    expect(teacherMatchesLevel(teachers[1], 'adult')).toBe(true)
    expect(teacherMatchesPriceBand(400, 'under_500')).toBe(true)
    expect(teacherMatchesPriceBand(1200, 'over_1000')).toBe(true)
    expect(
      filterTeachers(teachers, { language: 'afaan oromo' }).map((t) => t.id)
    ).toEqual(['c'])
    expect(
      filterTeachers(teachers, { priceBand: '500_1000' }).map((t) => t.id)
    ).toEqual(['c'])
  })

  it('availability filter only applies when availability data exists', () => {
    expect(
      filterTeachers(teachers, {
        hasAvailability: true,
        availableTeacherIds: new Set(['c']),
      }).map((t) => t.id)
    ).toEqual(['c'])
    // Tables not applied yet (null): filter must not hide everyone.
    expect(
      filterTeachers(teachers, {
        hasAvailability: true,
        availableTeacherIds: null,
      })
    ).toHaveLength(3)
  })

  it('sorts by experience and verified-first rating', () => {
    expect(
      filterTeachers(teachers, { sort: 'experience' }).map((t) => t.id)
    ).toEqual(['c', 'a', 'b'])
    expect(filterTeachers(teachers, { sort: 'rating' })[0].id).toBe('a')
  })
})

describe('notification state', () => {
  it('normalizes kinds and counts unread', () => {
    expect(normalizeKind('safety')).toBe('safety')
    expect(normalizeKind('bogus')).toBe('system')
    expect(
      unreadCount([
        {
          id: '1',
          kind: 'booking',
          title: '',
          body: '',
          link: null,
          read: false,
          createdAt: '',
        },
        {
          id: '2',
          kind: 'payment',
          title: '',
          body: '',
          link: null,
          read: true,
          createdAt: '',
        },
      ])
    ).toBe(1)
  })
})
