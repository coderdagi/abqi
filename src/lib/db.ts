/**
 * Abqi sample domain-content layer (Phase 2 migration target).
 *
 * Accounts and auth are real now — the Abqi API (`server/`, Express +
 * MySQL, see src/lib/api-auth.ts) is the only source of truth for who can
 * sign in. There are no demo/mock accounts anywhere in the app.
 *
 * This file still holds the sample *domain* content (bookings, lessons,
 * teachers, messages…) that the authenticated pages render today. It is
 * being migrated feature-by-feature onto real API endpoints (some features
 * still read legacy Supabase tables — see src/lib/supabase.ts); until a
 * given feature is migrated, it reads from here.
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

// The real teacher directory (Teacher type + fetched rows) now lives in
// `src/lib/teachers.ts`, backed by the Supabase `teachers` table — this used
// to be a hardcoded array here. `TEACHER_ID_ALIASES` below is a small,
// separate internal lookup kept only so the still-mock "Sample data · Phase 1
// preview" Courses/Attendance pages (whose seed courses/enrollments reference
// teacher ids like 't1') keep working; it is not the live teacher directory.

export type DocumentKind =
  | 'pdf'
  | 'png'
  | 'jpg'
  | 'jpeg'
  | 'webp'
  | 'gif'
  | 'doc'
  | 'docx'
  | 'ppt'
  | 'pptx'
  | 'xls'
  | 'xlsx'
  | 'txt'
  | 'zip'
  | 'other'

export interface Document {
  id: string
  title: string
  kind: DocumentKind
  fileUrl: string // download / preview URL
  sizeBytes: number
  mimeType: string
  uploadedBy: string // teacher id
  uploadedByName?: string
  uploadedAt: string
  courseId?: string
  subject?: string
  category?: string
  downloadCount: number
}

export interface Course {
  id: string
  teacherId: string
  name: string // teacher-set course name
  description?: string
  subject: string
  grades: string
  priceEtb: number
  format: 'Online' | 'In person'
  area?: string
  isActive: boolean
  verified?: boolean // admin-verified course badge
  createdAt: string
  studentCount: number
}

export interface StudentEnrollment {
  id: string
  courseId: string
  studentId: string // child id
  enrolledAt: string
  status: 'active' | 'completed' | 'dropped'
}

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused'

export interface Attendance {
  id: string
  courseId: string
  lessonId?: string
  studentId: string // child id
  date: string // YYYY-MM-DD
  status: AttendanceStatus
  markedBy: string // teacher id
  note?: string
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
  'Vocal & singing',
  'Music theory',
  'Coding',
  'Language conversation',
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
    email: 'learner@abqi.com',
    role: 'learner',
    name: 'Hana M.',
    label: 'Learner',
  },
  {
    id: 'a-teacher',
    email: 'teacher@abqi.com',
    role: 'teacher',
    name: 'Dawit B.',
    label: 'Teacher',
  },
  {
    id: 'a-parent',
    email: 'parent@abqi.com',
    role: 'parent',
    name: 'Selam T.',
    label: 'Parent',
  },
  {
    id: 'a-admin',
    email: 'admin@abqi.com',
    role: 'admin',
    name: 'Abqi Admin',
    label: 'Admin',
  },
  {
    id: 'a-owner',
    email: 'owner@abqi.com',
    role: 'owner',
    name: 'Abqi Founder',
    label: 'Owner',
  },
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

/**
 * Internal id/name lookup for the Courses/Attendance "Sample data · Phase 1
 * preview" pages only (their seed courses/enrollments/attendance rows
 * reference these ids as foreign keys). This is NOT the live teacher
 * directory — that's `fetchTeachers()` in `src/lib/teachers.ts`, backed by
 * the real `teachers` table in Supabase.
 */
const TEACHER_ID_ALIASES: { id: string; name: string }[] = [
  { id: 't1', name: 'Dawit Bekele' },
  { id: 't2', name: 'Selamawit Girma' },
  { id: 't3', name: 'Yonas Tesfaye' },
  { id: 't4', name: 'Ruth Hailu' },
  { id: 't5', name: 'Abel Kebede' },
  { id: 't6', name: 'Tigist Alemu' },
  { id: 't7', name: 'Samuel Desalegn' },
  { id: 't8', name: 'Eleni Mengistu' },
  { id: 't9', name: 'Mulugeta Assefa' },
  { id: 't10', name: 'Hanna Wolde' },
  { id: 't11', name: 'Meron Tadesse' },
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
    note: 'Sample booking · payment reference awaiting admin verification',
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
    link: 'https://meet.abqi.example/math-grade8-8f3a',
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

/**
 * Maps a signed-in account to its teacher record id (preview only).
 * The demo teacher account ("Dawit B.") corresponds to directory teacher
 * t1 ("Dawit Bekele"); unknown teacher accounts get no linked record.
 */
export function getTeacherIdForUser(email: string): string | undefined {
  const account = getAccountByEmail(email)
  if (!account || account.role !== 'teacher') return undefined
  const firstName = account.name.split(' ')[0]
  return TEACHER_ID_ALIASES.find((teacher) =>
    teacher.name.startsWith(firstName)
  )?.id
}

export function getChild(id: string): Child | undefined {
  return children.find((child) => child.id === id)
}

export function getChildrenForParent(parentId: string): Child[] {
  return children.filter((child) => child.parentId === parentId)
}

export function getTeacher(
  id: string
): { id: string; name: string } | undefined {
  return TEACHER_ID_ALIASES.find((teacher) => teacher.id === id)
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

export const documents: Document[] = [
  {
    id: 'doc-001',
    title: 'Mathematics Syllabus',
    kind: 'pdf',
    fileUrl: '/api/documents/doc-001/file',
    sizeBytes: 2_400,
    mimeType: 'application/pdf',
    uploadedBy: 't1',
    uploadedByName: 'Dawit Bekele',
    uploadedAt: '2026-12-01T09:00:00.000Z',
    courseId: 'c-101',
    subject: 'Mathematics',
    category: 'Mathematics',
    downloadCount: 14,
  },
  {
    id: 'doc-002',
    title: 'English Grammar Notes',
    kind: 'pdf',
    fileUrl: '/api/documents/doc-002/file',
    sizeBytes: 2_300,
    mimeType: 'application/pdf',
    uploadedBy: 't2',
    uploadedByName: 'Selamawit Girma',
    uploadedAt: '2026-12-03T14:20:00.000Z',
    courseId: 'c-102',
    subject: 'English',
    category: 'English',
    downloadCount: 9,
  },
  {
    id: 'doc-003',
    title: 'Physics Lab Notes',
    kind: 'pdf',
    fileUrl: '/api/documents/doc-003/file',
    sizeBytes: 2_200,
    mimeType: 'application/pdf',
    uploadedBy: 't4',
    uploadedByName: 'Yonas Kebede',
    uploadedAt: '2026-12-05T10:15:00.000Z',
    courseId: 'c-104',
    subject: 'Physics',
    category: 'Physics',
    downloadCount: 6,
  },
  {
    id: 'doc-004',
    title: 'Guitar Chord Charts',
    kind: 'pdf',
    fileUrl: '/api/documents/doc-004/file',
    sizeBytes: 2_100,
    mimeType: 'application/pdf',
    uploadedBy: 't3',
    uploadedByName: 'Nahom Tesfaye',
    uploadedAt: '2026-12-07T16:40:00.000Z',
    courseId: 'c-103',
    subject: 'Music',
    category: 'Music',
    downloadCount: 11,
  },
]

export const courses: Course[] = [
  {
    id: 'c-101',
    teacherId: 't1',
    name: 'Mathematics — National Exam Prep',
    description:
      'Complete Grade 8–12 mathematics with worked examples and past papers.',
    subject: 'Mathematics',
    grades: 'Grades 6–12',
    priceEtb: 450,
    format: 'Online',
    area: 'Bole, Addis Ababa',
    isActive: true,
    createdAt: '2026-09-01T08:00:00.000Z',
    studentCount: 2,
  },
  {
    id: 'c-102',
    teacherId: 't2',
    name: 'English — Conversation & Writing',
    description:
      'English conversation, essay structure and study habits for all levels.',
    subject: 'English',
    grades: 'Grades 4–12',
    priceEtb: 400,
    format: 'Online',
    area: 'Kazanchis, Addis Ababa',
    isActive: true,
    createdAt: '2026-09-05T08:00:00.000Z',
    studentCount: 2,
  },
  {
    id: 'c-103',
    teacherId: 't3',
    name: 'Guitar — Beginner to Intermediate',
    description:
      'Posture, tuning, music theory and songs you actually want to play.',
    subject: 'Guitar',
    grades: 'All ages',
    priceEtb: 500,
    format: 'In person',
    area: 'Sarbet, Addis Ababa',
    isActive: true,
    createdAt: '2026-09-10T08:00:00.000Z',
    studentCount: 1,
  },
  {
    id: 'c-104',
    teacherId: 't4',
    name: 'Science — Chemistry & Biology',
    description:
      'Past exam questions, diagrams and mark-loss tracking for senior students.',
    subject: 'Chemistry',
    grades: 'Grades 9–12',
    priceEtb: 550,
    format: 'Online',
    area: 'Piassa, Addis Ababa',
    isActive: true,
    createdAt: '2026-09-12T08:00:00.000Z',
    studentCount: 1,
  },
]

export const enrollments: StudentEnrollment[] = [
  {
    id: 'e-1',
    courseId: 'c-101',
    studentId: 'hana',
    enrolledAt: '2026-09-02T09:00:00.000Z',
    status: 'active',
  },
  {
    id: 'e-2',
    courseId: 'c-102',
    studentId: 'hana',
    enrolledAt: '2026-09-06T09:00:00.000Z',
    status: 'active',
  },
  {
    id: 'e-3',
    courseId: 'c-102',
    studentId: 'mimi',
    enrolledAt: '2026-09-06T09:00:00.000Z',
    status: 'active',
  },
  {
    id: 'e-4',
    courseId: 'c-103',
    studentId: 'mimi',
    enrolledAt: '2026-09-11T09:00:00.000Z',
    status: 'active',
  },
  {
    id: 'e-5',
    courseId: 'c-104',
    studentId: 'hana',
    enrolledAt: '2026-09-13T09:00:00.000Z',
    status: 'active',
  },
]

export const attendance: Attendance[] = [
  {
    id: 'att-1',
    courseId: 'c-101',
    studentId: 'hana',
    date: '2026-12-08',
    status: 'present',
    markedBy: 't1',
    note: 'On time',
  },
  {
    id: 'att-2',
    courseId: 'c-101',
    studentId: 'hana',
    date: '2026-12-10',
    status: 'present',
    markedBy: 't1',
    note: 'Participated well',
  },
  {
    id: 'att-3',
    courseId: 'c-101',
    studentId: 'hana',
    date: '2026-12-12',
    status: 'absent',
    markedBy: 't1',
    note: 'Family event',
  },
  {
    id: 'att-4',
    courseId: 'c-102',
    studentId: 'hana',
    date: '2026-12-09',
    status: 'present',
    markedBy: 't2',
    note: 'Good discussion',
  },
  {
    id: 'att-5',
    courseId: 'c-102',
    studentId: 'mimi',
    date: '2026-12-09',
    status: 'late',
    markedBy: 't2',
    note: 'Arrived 10 min late',
  },
  {
    id: 'att-6',
    courseId: 'c-103',
    studentId: 'mimi',
    date: '2026-12-11',
    status: 'present',
    markedBy: 't3',
    note: 'Learned first song',
  },
  {
    id: 'att-7',
    courseId: 'c-104',
    studentId: 'hana',
    date: '2026-12-13',
    status: 'absent',
    markedBy: 't4',
    note: 'Sick',
  },
]

export const auditLog: AuditEntry[] = [
  {
    id: 'aud-1201',
    action: 'payment.verified',
    actor: 'admin@abqi.com',
    target: 'TXN-48213 · ETB 600',
    at: '2026-12-15T08:12:00.000Z',
  },
  {
    id: 'aud-1200',
    action: 'teacher.approved',
    actor: 'owner@abqi.com',
    target: 'Abel Tesfaye',
    at: '2026-12-14T16:45:00.000Z',
  },
  {
    id: 'aud-1199',
    action: 'user.suspended',
    actor: 'admin@abqi.com',
    target: 'spam.account@example.com',
    at: '2026-12-14T11:30:00.000Z',
  },
  {
    id: 'aud-1198',
    action: 'payout.sent',
    actor: 'owner@abqi.com',
    target: 'PO-2026-048 · ETB 3,150',
    at: '2026-12-12T14:05:00.000Z',
  },
  {
    id: 'aud-1197',
    action: 'report.resolved',
    actor: 'admin@abqi.com',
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

/* ------------------------------------------------------------------ */
/* New entity query helpers                                           */
/* ------------------------------------------------------------------ */

export function getDocuments(): Document[] {
  return documents
}

export function getDocumentsForCourse(courseId: string): Document[] {
  return documents.filter((doc) => doc.courseId === courseId)
}

export function downloadDocument(id: string): void {
  const doc = documents.find((d) => d.id === id)
  if (!doc) return
  // Increment download counter (preview-only in-memory).
  const index = documents.findIndex((d) => d.id === id)
  if (index !== -1) {
    documents[index] = {
      ...documents[index],
      downloadCount: doc.downloadCount + 1,
    }
  }
  // Open the file when a DOM is available — the server seeder imports this
  // module too, where `window` does not exist.
  const scope = globalThis as {
    open?: (url: string, target?: string) => void
  }
  scope.open?.(doc.fileUrl, '_blank')
}

export function documentIcon(kind: DocumentKind): string {
  switch (kind) {
    case 'pdf':
      return 'FileText'
    case 'doc':
    case 'docx':
      return 'File'
    case 'ppt':
    case 'pptx':
      return 'Presentation'
    case 'xls':
    case 'xlsx':
      return 'FileSpreadsheet'
    case 'zip':
      return 'FileZip'
    case 'txt':
      return 'FileText'
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'webp':
    case 'gif':
      return 'FileImage'
    default:
      return 'File'
  }
}

export function getCourses(): Course[] {
  return courses
}

export function getCoursesForTeacher(teacherId: string): Course[] {
  return courses.filter((course) => course.teacherId === teacherId)
}

export function getCourse(id: string): Course | undefined {
  return courses.find((course) => course.id === id)
}

export function getEnrollmentsForCourse(courseId: string): StudentEnrollment[] {
  return enrollments.filter(
    (e) => e.courseId === courseId && e.status === 'active'
  )
}

export function getEnrollmentsForStudent(
  studentId: string
): StudentEnrollment[] {
  return enrollments.filter(
    (e) => e.studentId === studentId && e.status === 'active'
  )
}

export function getStudentsForCourse(courseId: string): Child[] {
  const enrollmentIds = getEnrollmentsForCourse(courseId).map(
    (e) => e.studentId
  )
  return children.filter((child) => enrollmentIds.includes(child.id))
}

export function getAttendanceForCourse(courseId: string): Attendance[] {
  return attendance.filter((a) => a.courseId === courseId)
}

export function getAttendanceForStudent(studentId: string): Attendance[] {
  return attendance.filter((a) => a.studentId === studentId)
}

export function getAttendanceStats(studentId: string): {
  present: number
  absent: number
  late: number
  excused: number
  total: number
  rate: number
} {
  const records = getAttendanceForStudent(studentId)
  const present = records.filter((r) => r.status === 'present').length
  const absent = records.filter((r) => r.status === 'absent').length
  const late = records.filter((r) => r.status === 'late').length
  const excused = records.filter((r) => r.status === 'excused').length
  const total = records.length
  const rate = total ? Math.round(((present + late) / total) * 100) : 0
  return { present, absent, late, excused, total, rate }
}

export function markAttendance(record: Omit<Attendance, 'id'>): Attendance {
  const next: Attendance = {
    ...record,
    id: `att-${Date.now()}`,
  }
  attendance.push(next)
  return next
}

export function updateAttendance(
  id: string,
  status: AttendanceStatus,
  note?: string
): void {
  const idx = attendance.findIndex((a) => a.id === id)
  if (idx === -1) return
  attendance[idx] = { ...attendance[idx], status, note }
}

export function getTeacherDashboardStats(teacherId: string): {
  courses: number
  students: number
  lessons: number
  attendanceRate: number
} {
  const teacherCourses = getCoursesForTeacher(teacherId)
  let totalStudents = 0
  let totalAttendance = 0
  let presentCount = 0
  for (const course of teacherCourses) {
    const students = getStudentsForCourse(course.id)
    totalStudents += students.length
    for (const student of students) {
      const stats = getAttendanceStats(student.id)
      totalAttendance += stats.total
      presentCount += stats.present
    }
  }
  return {
    courses: teacherCourses.length,
    students: totalStudents,
    lessons: lessons.filter((l) => l.teacher === getTeacher(teacherId)?.name)
      .length,
    attendanceRate: totalAttendance
      ? Math.round((presentCount / totalAttendance) * 100)
      : 0,
  }
}
