/**
 * Abki shared mock database layer (Phase 1 preview data).
 *
 * Central source of truth for the domain entities and seed data that power all
 * authenticated pages and workflows. Until Supabase is added (planned product
 * sequence step 2), this file is the "database structure."
 *
 * Design notes
 * ------------
 * - Every page can import from here instead of duplicating inline mock arrays.
 * - IDs are stable strings so records reference each other across features
 *   (a booking links a child to a teacher; a lesson links to a booking).
 * - Amounts are integers in ETB to match the existing preview data.
 * - Status values mirror the booking lifecycle used across the UI.
 */
import type { Role } from '@/lib/permissions'

export type RoleName = Role

export interface Account {
  id: string
  email: string
  role: RoleName
  name: string
  label?: string
}

/** Mock sign-in credentials only — never stored or transmitted in production. */
export interface MockCredential {
  email: string
  password: string
}

export interface Child {
  id: string
  parentId: string
  name: string
  grade: string
  birthYear: number
  subjects: string[]
  consent: string // e.g. 'Consent recorded · 12 Sep 2026'
}

export type BookingFormat = 'Online' | 'In person'

export type BookingStatus =
  | 'requested'
  | 'accepted'
  | 'awaiting_verification'
  | 'confirmed'
  | 'completed'
  | 'declined'
  | 'cancelled'
  | 'refunded'

export interface Booking {
  id: string
  childId: string
  teacherId: string
  subject: string
  teacher: string
  date: string
  time: string
  format: BookingFormat
  area?: string
  priceEtb: number
  status: BookingStatus
  note?: string
  rejectReason?: string
}

export interface Lesson {
  id: string
  subject: string
  teacher: string
  when?: string // upcoming: 'Today · 4:00 PM · 60 minutes'
  date?: string // past: '8 Dec'
  format: BookingFormat
  link?: string // online class link
  place?: string // in-person agreed place
  attended?: boolean
  notes?: string
  homework?: string
  rated?: number // 0 = not rated
  canDispute?: boolean
}

export interface Payment {
  id: string
  subject: string
  date: string
  amount: string // e.g. 'ETB 600'
  status: 'Verified' | 'Checking receipt' | 'Refunded'
  statusClass: 'text-success' | 'text-warning' | 'text-muted-foreground'
  reference: string
}

export interface ProgressSubject {
  subject: string
  percent: number
}

export type NotificationKind =
  'booking' | 'payment' | 'lesson' | 'payout' | 'system'

export interface Notification {
  id: string
  title: string
  body: string
  kind: NotificationKind
  read: boolean
  createdAt: string
}

export interface Teacher {
  id: string
  name: string
  subjects: string[]
  grades: string
  rating: number
  reviews: number
  priceEtb: number
  area: string
  online: boolean
  inPerson: boolean
  verified: boolean
  bio: string
  freeTimes: string[]
  recentReviews: { by: string; stars: number; text: string }[]
}

/* ------------------------------------------------------------------ */
/* Seed data                                                          */
/* ------------------------------------------------------------------ */

export const subjects = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Psychology',
  'Guitar',
  'Music theory',
  'Homework help',
] as const

export const areas = [
  'Bole, Addis Ababa',
  'Kazanchis, Addis Ababa',
  'Piassa, Addis Ababa',
  'Sarbet, Addis Ababa',
  'Megenagna, Addis Ababa',
  'Gerji, Addis Ababa',
  'Summit, Addis Ababa',
  'Kality, Addis Ababa',
  'Approved area · online first',
] as const

export const accounts: Account[] = [
  {
    id: 'a-learner',
    email: 'learner@abki.com',
    role: 'learner',
    name: 'Hana M.',
    label: 'Learner',
  },
  {
    id: 'a-teacher',
    email: 'teacher@abki.com',
    role: 'teacher',
    name: 'Dawit B.',
    label: 'Teacher',
  },
  {
    id: 'a-parent',
    email: 'parent@abki.com',
    role: 'parent',
    name: 'Selam T.',
    label: 'Parent',
  },
  {
    id: 'a-admin',
    email: 'admin@abki.com',
    role: 'admin',
    name: 'Abki Admin',
    label: 'Admin',
  },
  {
    id: 'a-owner',
    email: 'owner@abki.com',
    role: 'owner',
    name: 'Abki Founder',
    label: 'Owner',
  },
]

export const mockCredentials: MockCredential[] = [
  { email: 'learner@abki.com', password: 'learner123' },
  { email: 'teacher@abki.com', password: 'teacher123' },
  { email: 'parent@abki.com', password: 'parent123' },
  { email: 'admin@abki.com', password: 'admin123' },
  { email: 'owner@abki.com', password: 'owner123' },
]

export const children: Child[] = [
  {
    id: 'hana',
    parentId: 'a-parent',
    name: 'Hana',
    grade: 'Grade 8',
    birthYear: 2013,
    subjects: ['Mathematics', 'English'],
    consent: 'Consent recorded · 12 Sep 2026',
  },
  {
    id: 'mimi',
    parentId: 'a-parent',
    name: 'Mimi',
    grade: 'Grade 5',
    birthYear: 2016,
    subjects: ['Guitar', 'English'],
    consent: 'Consent recorded · 12 Sep 2026',
  },
]
export const teachers: Teacher[] = [
  {
    id: 't1',
    name: 'Dawit Bekele',
    subjects: ['Mathematics', 'Physics'],
    grades: 'Grades 6–12',
    rating: 4.9,
    reviews: 26,
    priceEtb: 450,
    area: 'Bole, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Mathematics and physics teacher with eight years of experience preparing students for national exams.',
    freeTimes: ['Mon 4:00–6:00 PM', 'Wed 4:00–6:00 PM', 'Sat 9:00 AM–1:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Hana',
        stars: 5,
        text: 'Explains fractions clearly and sends the worksheet before class.',
      },
      {
        by: 'Selam',
        stars: 5,
        text: 'Patient and well prepared. My exam score improved a lot.',
      },
    ],
  },
  {
    id: 't2',
    name: 'Selamawit Girma',
    subjects: ['English', 'Psychology'],
    grades: 'Grades 4–12',
    rating: 4.8,
    reviews: 31,
    priceEtb: 400,
    area: 'Kazanchis, Addis Ababa',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'English language teacher and counsellor. Focuses on conversation, writing structure and study habits.',
    freeTimes: [
      'Tue 5:00–7:00 PM',
      'Thu 5:00–7:00 PM',
      'Sun 10:00 AM–12:00 PM',
    ],
    recentReviews: [
      {
        by: "Mimi's parent",
        stars: 5,
        text: 'My daughter now reads aloud without fear. Very kind teacher.',
      },
      {
        by: 'Jonas',
        stars: 4,
        text: 'Great writing feedback, homework is corrected quickly.',
      },
    ],
  },
  {
    id: 't3',
    name: 'Yonas Tesfaye',
    subjects: ['Guitar', 'Music theory'],
    grades: 'All ages',
    rating: 4.7,
    reviews: 18,
    priceEtb: 500,
    area: 'Sarbet, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Guitar teacher performing since high school. First lesson covers posture, tuning and one song you actually like.',
    freeTimes: ['Mon 6:00–8:00 PM', 'Fri 4:00–7:00 PM'],
    recentReviews: [
      {
        by: 'Miki',
        stars: 5,
        text: 'Played my first song in three weeks. Fun lessons.',
      },
      {
        by: 'Abel',
        stars: 4,
        text: 'Clear explanations, brings printed tabs.',
      },
    ],
  },
  {
    id: 't4',
    name: 'Ruth Hailu',
    subjects: ['Chemistry', 'Biology'],
    grades: 'Grades 9–12',
    rating: 4.9,
    reviews: 42,
    priceEtb: 550,
    area: 'Piassa, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Science teacher for Grade 10–12 students. Uses past exam questions every session and tracks where marks are lost.',
    freeTimes: ['Tue 2:00–5:00 PM', 'Thu 2:00–5:00 PM', 'Sat 2:00–5:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Miki',
        stars: 5,
        text: 'Strict about practice, but the results are real.',
      },
      {
        by: 'Hana',
        stars: 5,
        text: 'Chemistry finally makes sense. Diagrams are very clear.',
      },
    ],
  },
  {
    id: 't5',
    name: 'Abel Kebede',
    subjects: ['Mathematics'],
    grades: 'Grades 6–10',
    rating: 4.6,
    reviews: 15,
    priceEtb: 350,
    area: 'Megenagna, Addis Ababa',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'Friendly mathematics tutor for middle school students who need confidence back. Short quizzes at the start of every lesson.',
    freeTimes: ['Mon 5:00–7:00 PM', 'Wed 5:00–7:00 PM', 'Sun 2:00–5:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Jonas',
        stars: 5,
        text: 'Very patient with a shy learner. Homework is reasonable.',
      },
      { by: 'Sara', stars: 4, text: 'Good pace, explains step by step.' },
    ],
  },
  {
    id: 't6',
    name: 'Tigist Alemu',
    subjects: ['English', 'Homework help'],
    grades: 'Grades 1–8',
    rating: 4.8,
    reviews: 22,
    priceEtb: 300,
    area: 'Gerji, Addis Ababa',
    online: true,
    inPerson: true,
    verified: true,
    bio: 'Primary school teacher helping young learners with reading, spelling and homework routines. Parents receive a short note after each lesson.',
    freeTimes: ['Tue 3:00–5:00 PM', 'Thu 3:00–5:00 PM', 'Sat 9:00–11:00 AM'],
    recentReviews: [
      {
        by: 'Parent of Lidiya',
        stars: 5,
        text: 'Sends a note after every class. We know exactly what to practise.',
      },
      { by: 'Noam', stars: 5, text: 'Kind and structured. Recommended.' },
    ],
  },
  {
    id: 't7',
    name: 'Samuel Desalegn',
    subjects: ['Physics', 'Mathematics'],
    grades: 'Grades 9–12',
    rating: 4.5,
    reviews: 12,
    priceEtb: 480,
    area: 'Summit, Addis Ababa',
    online: true,
    inPerson: true,
    verified: false,
    bio: 'Engineering student tutoring senior students. Focus on solving under time pressure with past papers.',
    freeTimes: ['Mon 7:00–9:00 PM', 'Thu 7:00–9:00 PM', 'Sat 4:00–6:00 PM'],
    recentReviews: [
      {
        by: 'Yared',
        stars: 5,
        text: 'Great at explaining mechanics problems quickly.',
      },
      { by: 'Lia', stars: 4, text: 'Clear and friendly, good notes.' },
    ],
  },
  {
    id: 't8',
    name: 'Eleni Mengistu',
    subjects: ['Biology', 'Psychology'],
    grades: 'Grades 10–12',
    rating: 4.7,
    reviews: 19,
    priceEtb: 420,
    area: 'Bole, Addis Ababa',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'Biology teacher with a counselling background. Combines exam preparation with study-planning sessions for stressed students.',
    freeTimes: ['Wed 4:00–6:00 PM', 'Fri 4:00–6:00 PM', 'Sun 4:00–6:00 PM'],
    recentReviews: [
      {
        by: 'Parent of Sara',
        stars: 5,
        text: 'Helped more with confidence than with biology alone.',
      },
      {
        by: 'Ephrem',
        stars: 4,
        text: 'Well organised notes before each class.',
      },
    ],
  },
  {
    id: 't9',
    name: 'Mulugeta Assefa',
    subjects: ['Mathematics', 'Homework help'],
    grades: 'Grades 1–8',
    rating: 4.4,
    reviews: 9,
    priceEtb: 280,
    area: 'Kality, Addis Ababa',
    online: false,
    inPerson: true,
    verified: true,
    bio: 'Retired mathematics teacher offering in-person lessons for primary students. Small groups of up to three learners.',
    freeTimes: ['Mon 9:00–11:00 AM', 'Wed 9:00–11:00 AM', 'Fri 9:00–11:00 AM'],
    recentReviews: [
      {
        by: 'Parent of two',
        stars: 5,
        text: 'Old-school teaching that works. The children enjoy the group.',
      },
      { by: 'Bethel', stars: 4, text: 'Very experienced and punctual.' },
    ],
  },
  {
    id: 't10',
    name: 'Hanna Wolde',
    subjects: ['Guitar', 'English'],
    grades: 'All ages',
    rating: 4.6,
    reviews: 14,
    priceEtb: 380,
    area: 'Approved area · online first',
    online: true,
    inPerson: false,
    verified: true,
    bio: 'Guitar and English lessons with a focus on songs and pronunciation. Good fit for beginners of any age.',
    freeTimes: ['Tue 6:00–8:00 PM', 'Sat 10:00 AM–12:00 PM'],
    recentReviews: [
      { by: 'Mimi', stars: 5, text: 'Learned a full song in four lessons.' },
      { by: 'Noam', stars: 4, text: 'Fun and relaxed sessions.' },
    ],
  },
]

export const bookings: Booking[] = [
  {
    id: 'B-1041',
    childId: 'hana',
    teacherId: 't2',
    subject: 'English',
    teacher: 'Selamawit Girma',
    date: '20 Dec',
    time: '5:00 PM',
    format: 'Online',
    priceEtb: 400,
    status: 'requested',
    note: 'Sent 18 hours ago · teacher answers within 24 hours',
  },
  {
    id: 'B-1039',
    childId: 'mimi',
    teacherId: 't3',
    subject: 'Guitar',
    teacher: 'Yonas Tesfaye',
    date: '19 Dec',
    time: '6:00 PM',
    format: 'In person',
    area: 'Sarbet, Addis Ababa',
    priceEtb: 500,
    status: 'accepted',
    note: 'Pay within 24 hours of acceptance',
  },
  {
    id: 'B-1036',
    childId: 'hana',
    teacherId: 't1',
    subject: 'Mathematics',
    teacher: 'Dawit Bekele',
    date: '15 Dec',
    time: '4:00 PM',
    format: 'Online',
    priceEtb: 450,
    status: 'awaiting_verification',
    note: 'Receipt submitted · checked within 12 hours',
  },
  {
    id: 'B-1024',
    childId: 'hana',
    teacherId: 't1',
    subject: 'Mathematics',
    teacher: 'Dawit Bekele',
    date: 'Today',
    time: '4:00 PM',
    format: 'Online',
    priceEtb: 450,
    status: 'confirmed',
    note: 'Class link is ready',
  },
  {
    id: 'B-1019',
    childId: 'hana',
    teacherId: 't4',
    subject: 'Physics',
    teacher: 'Ruth Hailu',
    date: '8 Dec',
    time: '7:00 PM',
    format: 'Online',
    priceEtb: 480,
    status: 'completed',
    note: 'Lesson completed · you can rate it',
  },
  {
    id: 'B-1015',
    childId: 'mimi',
    teacherId: 't6',
    subject: 'English',
    teacher: 'Tigist Alemu',
    date: '2 Dec',
    time: '3:00 PM',
    format: 'In person',
    area: 'Gerji, Addis Ababa',
    priceEtb: 300,
    status: 'refunded',
    note: 'Cancelled 24 hours ahead · ETB 300 refunded',
  },
  {
    id: 'B-1012',
    childId: 'mimi',
    teacherId: 't3',
    subject: 'Guitar',
    teacher: 'Yonas Tesfaye',
    date: '29 Nov',
    time: '6:00 PM',
    format: 'In person',
    area: 'Sarbet, Addis Ababa',
    priceEtb: 500,
    status: 'cancelled',
    note: 'Cancelled by the teacher · no charge',
  },
]
export const lessons: Lesson[] = [
  {
    id: 'L-208',
    subject: 'Mathematics',
    teacher: 'Dawit Bekele',
    when: 'Today · 4:00 PM · 60 minutes',
    format: 'Online',
    link: 'https://meet.abki.example/math-grade8-8f3a',
  },
  {
    id: 'L-209',
    subject: 'English',
    teacher: 'Selamawit Girma',
    when: '18 Dec · 5:00 PM · 60 minutes',
    format: 'In person',
    place: 'Agreed area: Kazanchis, Addis Ababa',
  },
  {
    id: 'L-204',
    subject: 'Physics',
    teacher: 'Ruth Hailu',
    date: '8 Dec',
    format: 'Online',
    attended: true,
    notes: "Newton's second law — worked examples 1–6.",
    homework: 'Worksheet 4, due Friday.',
    rated: 5,
    canDispute: false,
  },
  {
    id: 'L-201',
    subject: 'Mathematics',
    teacher: 'Dawit Bekele',
    date: '5 Dec',
    format: 'Online',
    attended: true,
    notes: 'Fractions and ratios; retook quiz 2 (score 9/10).',
    homework: 'Practice questions 7–12.',
    rated: 0,
    canDispute: false,
  },
  {
    id: 'L-198',
    subject: 'Chemistry',
    teacher: 'Ruth Hailu',
    date: '1 Dec',
    format: 'Online',
    attended: false,
    notes: 'Absent — join link not opened.',
    homework: 'None recorded.',
    rated: 0,
    canDispute: true,
  },
]

export const payments: Payment[] = [
  {
    id: 'p1',
    subject: 'Mathematics',
    date: '15 Dec 2026',
    amount: 'ETB 600',
    status: 'Verified',
    statusClass: 'text-success',
    reference: 'ABK-2415',
  },
  {
    id: 'p2',
    subject: 'English',
    date: '18 Dec 2026',
    amount: 'ETB 600',
    status: 'Checking receipt',
    statusClass: 'text-warning',
    reference: 'ABK-2418',
  },
  {
    id: 'p3',
    subject: 'Guitar',
    date: '12 Dec 2026',
    amount: 'ETB 450',
    status: 'Verified',
    statusClass: 'text-success',
    reference: 'ABK-2412',
  },
  {
    id: 'p4',
    subject: 'English',
    date: '5 Dec 2026',
    amount: 'ETB 600',
    status: 'Refunded',
    statusClass: 'text-muted-foreground',
    reference: 'ABK-2405',
  },
  {
    id: 'p5',
    subject: 'Mathematics',
    date: '1 Dec 2026',
    amount: 'ETB 600',
    status: 'Verified',
    statusClass: 'text-success',
    reference: 'ABK-2401',
  },
]

export const progress: ProgressSubject[] = [
  { subject: 'Mathematics', percent: 72 },
  { subject: 'English', percent: 58 },
  { subject: 'Guitar', percent: 35 },
]

export const notifications: Notification[] = [
  {
    id: 'n1',
    title: 'Payment approved',
    body: 'Your receipt for Mathematics (15 Dec) was verified',
    kind: 'payment',
    read: false,
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'n2',
    title: 'Teacher answered your request',
    body: 'Selamawit accepted your English lesson',
    kind: 'booking',
    read: false,
    createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'n3',
    title: 'Homework due Friday',
    body: 'Physics worksheet 4 is due this Friday',
    kind: 'lesson',
    read: false,
    createdAt: new Date(Date.now() - 9 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'n4',
    title: 'Payout sent',
    body: 'ETB 3,150 (PO-2026-048) was transferred to your wallet',
    kind: 'payout',
    read: true,
    createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
  },
]

/* ------------------------------------------------------------------ */
/* Query helpers                                                      */
/* ------------------------------------------------------------------ */

export function getAccount(id: string): Account | undefined {
  return accounts.find((account) => account.id === id)
}

export function getAccountByEmail(email: string): Account | undefined {
  const normalized = email.trim().toLowerCase()
  return accounts.find((account) => account.email.toLowerCase() === normalized)
}

export function getCredential(email: string): MockCredential | undefined {
  const normalized = email.trim().toLowerCase()
  return mockCredentials.find(
    (credential) => credential.email.toLowerCase() === normalized
  )
}

export function getChild(id: string): Child | undefined {
  return children.find((child) => child.id === id)
}

export function getChildrenForParent(parentId: string): Child[] {
  return children.filter((child) => child.parentId === parentId)
}

export function getTeacher(id: string): Teacher | undefined {
  return teachers.find((teacher) => teacher.id === id)
}

export function getBookingsForChild(childId: string): Booking[] {
  return bookings.filter((booking) => booking.childId === childId)
}

export function getBookingsByStatus(status: BookingStatus): Booking[] {
  return bookings.filter((booking) => booking.status === status)
}

export function getUpcomingLessons(): Lesson[] {
  return lessons.filter((lesson) => lesson.when !== undefined)
}

export function getPastLessons(): Lesson[] {
  return lessons.filter((lesson) => lesson.date !== undefined)
}

/* ------------------------------------------------------------------ *
 * Operations entities (spec §7: rides, payouts, materials, audit log)
 * ------------------------------------------------------------------ */

export type RideStatus = 'requested' | 'approved' | 'rejected' | 'paid'

export interface Ride {
  id: string
  teacherName: string
  bookingRef: string
  from: string
  to: string
  km: number
  claimEtb: number
  status: RideStatus
  requestedAt: string
}

export type PayoutStatus = 'pending' | 'processing' | 'sent' | 'failed'

export interface Payout {
  id: string
  teacherName: string
  amountEtb: number
  period: string
  status: PayoutStatus
  method: 'Bank' | 'telebirr' | 'CBE Birr'
  createdAt: string
}

export interface Material {
  id: string
  teacherName: string
  subject: string
  title: string
  kind: 'worksheet' | 'notes' | 'video' | 'audio'
  uploadedAt: string
  nextDueAt: string
}

export type AuditAction =
  | 'user.role_changed'
  | 'user.suspended'
  | 'payment.verified'
  | 'payment.rejected'
  | 'teacher.approved'
  | 'payout.sent'
  | 'report.resolved'

export interface AuditEntry {
  id: string
  action: AuditAction
  actor: string
  target: string
  at: string
}

export const rides: Ride[] = [
  {
    id: 'ride-048',
    teacherName: 'Yonas Kebede',
    bookingRef: 'BK-2026-118',
    from: 'Kazanchis',
    to: 'Megenagna',
    km: 7.4,
    claimEtb: 180,
    status: 'requested',
    requestedAt: '2026-12-14T09:20:00.000Z',
  },
  {
    id: 'ride-047',
    teacherName: 'Selamawit Girma',
    bookingRef: 'BK-2026-115',
    from: 'Piassa',
    to: 'Bole',
    km: 6.1,
    claimEtb: 160,
    status: 'approved',
    requestedAt: '2026-12-13T15:05:00.000Z',
  },
  {
    id: 'ride-046',
    teacherName: 'Dawit Tesfaye',
    bookingRef: 'BK-2026-111',
    from: 'Sarbet',
    to: 'Gerji',
    km: 4.2,
    claimEtb: 0,
    status: 'rejected',
    requestedAt: '2026-12-12T08:40:00.000Z',
  },
  {
    id: 'ride-045',
    teacherName: 'Marta Alemu',
    bookingRef: 'BK-2026-109',
    from: 'Bole',
    to: 'Ayat',
    km: 9.8,
    claimEtb: 240,
    status: 'paid',
    requestedAt: '2026-12-11T12:15:00.000Z',
  },
]

export const payouts: Payout[] = [
  {
    id: 'PO-2026-048',
    teacherName: 'Dawit Tesfaye',
    amountEtb: 3150,
    period: '8–12 Dec 2026',
    status: 'sent',
    method: 'telebirr',
    createdAt: '2026-12-12T14:00:00.000Z',
  },
  {
    id: 'PO-2026-049',
    teacherName: 'Selamawit Girma',
    amountEtb: 2480,
    period: '8–12 Dec 2026',
    status: 'processing',
    method: 'Bank',
    createdAt: '2026-12-13T14:00:00.000Z',
  },
  {
    id: 'PO-2026-050',
    teacherName: 'Yonas Kebede',
    amountEtb: 1960,
    period: '8–12 Dec 2026',
    status: 'pending',
    method: 'CBE Birr',
    createdAt: '2026-12-14T14:00:00.000Z',
  },
  {
    id: 'PO-2026-047',
    teacherName: 'Marta Alemu',
    amountEtb: 4120,
    period: '1–5 Dec 2026',
    status: 'failed',
    method: 'Bank',
    createdAt: '2026-12-05T14:00:00.000Z',
  },
]

export const materials: Material[] = [
  {
    id: 'mat-031',
    teacherName: 'Dawit Tesfaye',
    subject: 'Mathematics',
    title: 'Algebra worksheet 3',
    kind: 'worksheet',
    uploadedAt: '2026-12-10T10:00:00.000Z',
    nextDueAt: '2026-12-25T10:00:00.000Z',
  },
  {
    id: 'mat-030',
    teacherName: 'Selamawit Girma',
    subject: 'English',
    title: 'Reading log — week 6',
    kind: 'notes',
    uploadedAt: '2026-12-09T16:30:00.000Z',
    nextDueAt: '2026-12-24T16:30:00.000Z',
  },
  {
    id: 'mat-029',
    teacherName: 'Yonas Kebede',
    subject: 'Guitar',
    title: 'Open chords practice (video)',
    kind: 'video',
    uploadedAt: '2026-12-02T18:00:00.000Z',
    nextDueAt: '2026-12-17T18:00:00.000Z',
  },
]

export const auditLog: AuditEntry[] = [
  {
    id: 'aud-1201',
    action: 'payment.verified',
    actor: 'admin@abki.com',
    target: 'TXN-48213 · ETB 600',
    at: '2026-12-15T08:12:00.000Z',
  },
  {
    id: 'aud-1200',
    action: 'teacher.approved',
    actor: 'owner@abki.com',
    target: 'Abel Tesfaye',
    at: '2026-12-14T16:45:00.000Z',
  },
  {
    id: 'aud-1199',
    action: 'user.suspended',
    actor: 'admin@abki.com',
    target: 'spam.account@example.com',
    at: '2026-12-14T11:30:00.000Z',
  },
  {
    id: 'aud-1198',
    action: 'payout.sent',
    actor: 'owner@abki.com',
    target: 'PO-2026-048 · ETB 3,150',
    at: '2026-12-12T14:05:00.000Z',
  },
  {
    id: 'aud-1197',
    action: 'report.resolved',
    actor: 'admin@abki.com',
    target: 'Missed lesson report · learner',
    at: '2026-12-11T09:50:00.000Z',
  },
]

export function getRidesByStatus(status: RideStatus): Ride[] {
  return rides.filter((ride) => ride.status === status)
}

export function getPayoutsByStatus(status: PayoutStatus): Payout[] {
  return payouts.filter((payout) => payout.status === status)
}

export function getMaterialsForTeacher(teacherName: string): Material[] {
  return materials.filter((material) => material.teacherName === teacherName)
}

/** Spec R10: material must be refreshed at least every 15 days. */
export function isMaterialOverdue(material: Material): boolean {
  return Date.now() > new Date(material.nextDueAt).getTime()
}
