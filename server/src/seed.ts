/**
 * Database seeder — runs once against an empty database.
 *
 * Most domain seeds come straight from the frontend's single source of truth
 * (`src/lib/db.ts`) so the API returns exactly the shapes the UI expects.
 * `teachers` is the one exception: the frontend's mock teacher directory was
 * removed once the real directory moved to the `teachers` table in Supabase
 * (see src/lib/teachers.ts) — this server now seeds its own decoupled copy
 * from `./teachers-seed` so `pnpm server:dev` still has sample rows locally.
 *
 * There are no demo/mock login accounts: every seeded `users` row gets a
 * random, unknown password hash purely so the rest of the sample data (which
 * references these ids as foreign keys) stays referentially valid in this
 * embedded dev database. Real accounts — the only ones anyone can sign in
 * with — live in Supabase Auth (see src/lib/supabase.ts), not here.
 */
import { randomBytes } from 'node:crypto'
import { hash } from 'bcryptjs'
import {
  accounts,
  auditLog,
  bookings,
  children,
  lessons,
  materials,
  notifications,
  payments,
  payouts,
  progress,
  rides,
} from '../../src/lib/db'
import { teachers } from './teachers-seed'
import type { Db } from './db'

function randomPassword(): string {
  return randomBytes(24).toString('base64url')
}

function nextWeekday(offset: number) {
  const d = new Date()
  d.setDate(d.getDate() + ((offset + 7) % 7 || 7))
  return d.toISOString().slice(0, 10)
}

function hoursAgo(h: number) {
  return new Date(Date.now() - h * 60 * 60 * 1000).toISOString()
}

/** Lesson request seeds — mirror of src/stores/requests-store.ts. */
const requestSeeds = [
  {
    id: 'req-1',
    learner_name: 'Hana Mekonnen',
    learner_email: 'learner@abqi.com',
    teacher_name: 'Dawit Tesfaye',
    subject: 'Mathematics · Grade 8',
    request_date: nextWeekday(2),
    start_time: '16:00',
    end_time: '17:00',
    format: 'online',
    note: 'Struggling with linear equations — needs exam prep help.',
    area: 'Bole, Addis Ababa',
    price_etb: null as number | null,
    status: 'pending',
    created_at: hoursAgo(3),
  },
  {
    id: 'req-2',
    learner_name: 'Mimi Alemu',
    learner_email: 'mimi@example.com',
    teacher_name: 'Selamawit Girma',
    subject: 'English · Grade 6',
    request_date: nextWeekday(3),
    start_time: '18:00',
    end_time: '19:00',
    format: 'in-person',
    note: 'Reading comprehension and essay writing practice.',
    area: 'Piassa, Addis Ababa',
    price_etb: null,
    status: 'pending',
    created_at: hoursAgo(9),
  },
  {
    id: 'req-3',
    learner_name: 'Miki Tesfaye',
    learner_email: 'miki@example.com',
    teacher_name: 'Yonas Kebede',
    subject: 'Guitar · Beginner',
    request_date: nextWeekday(4),
    start_time: '17:00',
    end_time: '18:00',
    format: 'online',
    note: 'Complete beginner — wants to learn open chords first.',
    area: 'Kazanchis, Addis Ababa',
    price_etb: null,
    status: 'pending',
    created_at: hoursAgo(20),
  },
  {
    id: 'req-4',
    learner_name: 'Sara Wolde',
    learner_email: 'sara@example.com',
    teacher_name: 'Dawit Tesfaye',
    subject: 'Mathematics · Grade 10',
    request_date: nextWeekday(-3),
    start_time: '10:00',
    end_time: '11:00',
    format: 'online',
    note: 'Trigonometry review before the midterm.',
    area: 'Online',
    price_etb: null,
    status: 'accepted',
    created_at: hoursAgo(72),
  },
  {
    id: 'req-5',
    learner_name: 'Abel Getachew',
    learner_email: 'abel@example.com',
    teacher_name: 'Yonas Kebede',
    subject: 'Homework help · Grade 7',
    request_date: nextWeekday(-5),
    start_time: '19:00',
    end_time: '19:30',
    format: 'online',
    note: 'Weekly homework support.',
    area: 'Online',
    price_etb: null,
    status: 'declined',
    created_at: hoursAgo(120),
  },
]

/**
 * Extra directory users so /users has a realistic roster (the mock UI used
 * 500 faker rows). No one can sign in as these — see randomPassword() below.
 */
const extraUsers: {
  id: string
  name: string
  email: string
  role: string
  status: string
  phone: string
  created: string
}[] = [
  ['Yonas Kebede', 'yonas.kebede@abqi.com', 'teacher', 'active', '2026-09-04'],
  ['Selamawit Girma', 'selamawit.girma@abqi.com', 'teacher', 'active', '2026-09-06'],
  ['Marta Alemu', 'marta.alemu@abqi.com', 'teacher', 'active', '2026-09-11'],
  ['Dawit Tesfaye', 'dawit.tesfaye@abqi.com', 'teacher', 'active', '2026-09-15'],
  ['Ruth Hailu', 'ruth.hailu@abqi.com', 'teacher', 'invited', '2026-10-02'],
  ['Tigist Alemu', 'tigist.alemu@abqi.com', 'teacher', 'active', '2026-10-08'],
  ['Abel Tesfaye', 'abel.tesfaye@abqi.com', 'teacher', 'invited', '2026-11-21'],
  ['Hana Mekonnen', 'hana.mekonnen@abqi.com', 'learner', 'active', '2026-09-02'],
  ['Mimi Alemu', 'mimi.alemu@example.com', 'learner', 'active', '2026-09-19'],
  ['Miki Tesfaye', 'miki.tesfaye@example.com', 'learner', 'active', '2026-10-01'],
  ['Sara Wolde', 'sara.wolde@example.com', 'learner', 'active', '2026-10-12'],
  ['Abel Getachew', 'abel.getachew@example.com', 'learner', 'inactive', '2026-10-20'],
  ['Betelhem Alemu', 'betelhem@example.com', 'learner', 'active', '2026-11-03'],
  ['Kalkidan Tesfaye', 'kalkidan@example.com', 'learner', 'active', '2026-11-14'],
  ['Nardos Getachew', 'nardos@example.com', 'learner', 'suspended', '2026-11-28'],
  ['Selamawit Bekele', 'selam.bekele@example.com', 'parent', 'active', '2026-09-08'],
  ['Mulugeta Alemu', 'mulugeta@example.com', 'parent', 'active', '2026-09-22'],
  ['Tigist Wolde', 'tigist.wolde@example.com', 'parent', 'active', '2026-10-05'],
  ['Samuel Girma', 'samuel.girma@example.com', 'parent', 'invited', '2026-10-17'],
  ['Rahel Tesfaye', 'rahel.tesfaye@example.com', 'parent', 'active', '2026-11-01'],
  ['Ephrem Kebede', 'ephrem@example.com', 'parent', 'active', '2026-11-19'],
  ['Meseret Alemu', 'meseret@example.com', 'parent', 'inactive', '2026-12-01'],
  ['Abqi Support', 'support@abqi.com', 'admin', 'active', '2026-08-30'],
  ['Operations Admin', 'ops.admin@abqi.com', 'admin', 'active', '2026-09-25'],
  ['Finance Admin', 'finance.admin@abqi.com', 'admin', 'active', '2026-10-14'],
  ['Co-founder', 'cofounder@abqi.com', 'owner', 'active', '2026-08-28'],
  ['Girma Bekele', 'girma.bekele@example.com', 'learner', 'active', '2026-12-05'],
  ['Lidiya Worku', 'lidiya@example.com', 'learner', 'invited', '2026-12-08'],
  ['Yohannes Tesfaye', 'yohannes@example.com', 'teacher', 'suspended', '2026-10-29'],
  ['Eden Alemu', 'eden.alemu@example.com', 'learner', 'active', '2026-12-11'],
  ['Fitsum Girma', 'fitsum@example.com', 'parent', 'active', '2026-12-12'],
  ['Hirut Wolde', 'hirut@example.com', 'learner', 'active', '2026-12-14'],
].map(([name, email, role, status, created], i) => ({
  id: `u-${i + 1}`,
  name,
  email,
  role,
  status,
  phone: `+251 9${String(10 + i).padStart(2, '0')} ${String(100 + i * 7).slice(0, 3)} ${String(1000 + i * 13).slice(0, 4)}`,
  created,
}))

async function insertRows(
  db: Db,
  table: string,
  cols: string[],
  rows: unknown[][],
) {
  if (rows.length === 0) return
  // Stay well under the 65535 bind-parameter limit per statement.
  const chunkSize = Math.max(1, Math.floor(60000 / cols.length))
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    const params: unknown[] = []
    const tuples = chunk.map(
      (row) =>
        `(${row
          .map((value) => {
            params.push(value)
            return `$${params.length}`
          })
          .join(', ')})`,
    )
    await db.query(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES ${tuples.join(', ')} ON CONFLICT DO NOTHING`,
      params,
    )
  }
}

/** Returns true when the database was empty and got seeded. */
export async function seedIfEmpty(db: Db): Promise<boolean> {
  const { rows } = await db.query('SELECT count(*) AS n FROM users')
  if (rows[0]?.n > 0) return false

  console.log('[seed] empty database — seeding sample directory + domain data…')

  // 1. Directory users — no demo/mock login accounts. Every row gets its own
  //    random, never-shared password hash; nobody can sign in as these.
  const userRows: unknown[][] = []
  for (const account of accounts) {
    userRows.push([
      account.id,
      account.email,
      await hash(randomPassword(), 10),
      account.name,
      account.role,
      'active',
      null,
      '2026-08-28T09:00:00.000Z',
      '2026-08-28T09:00:00.000Z',
      '2026-08-28T09:00:00.000Z',
    ])
  }
  for (const user of extraUsers) {
    userRows.push([
      user.id,
      user.email,
      await hash(randomPassword(), 10),
      user.name,
      user.role,
      user.status,
      user.phone,
      `${user.created}T09:00:00.000Z`,
      `${user.created}T09:00:00.000Z`,
      `${user.created}T09:00:00.000Z`,
    ])
  }
  await insertRows(
    db,
    'users',
    ['id', 'email', 'password_hash', 'name', 'role', 'status', 'phone', 'created_at', 'updated_at', 'email_verified_at'],
    userRows,
  )

  // 2. Domain data (same order as the FK chain)
  await insertRows(
    db,
    'teachers',
    ['id', 'name', 'subjects', 'grades', 'rating', 'reviews', 'price_etb', 'area', 'online', 'in_person', 'verified', 'bio', 'free_times', 'recent_reviews'],
    teachers.map((t) => [
      t.id, t.name, JSON.stringify(t.subjects), t.grades, t.rating, t.reviews,
      t.priceEtb, t.area, t.online, t.inPerson, t.verified, t.bio,
      JSON.stringify(t.freeTimes), JSON.stringify(t.recentReviews),
    ]),
  )

  await insertRows(
    db,
    'children',
    ['id', 'parent_id', 'name', 'grade', 'birth_year', 'subjects', 'consent'],
    children.map((c) => [
      c.id, c.parentId, c.name, c.grade, c.birthYear,
      JSON.stringify(c.subjects), c.consent,
    ]),
  )

  await insertRows(
    db,
    'bookings',
    ['id', 'child_id', 'teacher_id', 'subject', 'teacher', 'booking_date', 'booking_time', 'format', 'area', 'price_etb', 'status', 'note', 'reject_reason'],
    bookings.map((b) => [
      b.id, b.childId, b.teacherId, b.subject, b.teacher, b.date, b.time,
      b.format, b.area ?? null, b.priceEtb, b.status, b.note ?? null,
      b.rejectReason ?? null,
    ]),
  )

  await insertRows(
    db,
    'lessons',
    ['id', 'subject', 'teacher', 'lesson_when', 'lesson_date', 'format', 'link', 'place', 'attended', 'notes', 'homework', 'rated', 'can_dispute'],
    lessons.map((l) => [
      l.id, l.subject, l.teacher, l.when ?? null, l.date ?? null, l.format,
      l.link ?? null, l.place ?? null, l.attended ?? null, l.notes ?? null,
      l.homework ?? null, l.rated ?? 0, l.canDispute ?? false,
    ]),
  )

  await insertRows(
    db,
    'payments',
    ['id', 'subject', 'paid_on', 'amount_etb', 'status', 'reference'],
    payments.map((p) => [
      p.id, p.subject, p.date,
      // amount is stored as integer ETB: 'ETB 600' -> 600
      Number(String(p.amount).replace(/[^\d]/g, '')) || 0,
      p.status, p.reference,
    ]),
  )

  await insertRows(
    db,
    'progress',
    ['subject', 'percent'],
    progress.map((p) => [p.subject, p.percent]),
  )

  await insertRows(
    db,
    'notifications',
    ['id', 'email', 'title', 'body', 'kind', 'is_read', 'created_at'],
    notifications.map((n) => [
      n.id, 'learner@abqi.com', n.title, n.body, n.kind, n.read, n.createdAt,
    ]),
  )

  await insertRows(
    db,
    'lesson_requests',
    ['id', 'learner_name', 'learner_email', 'teacher_name', 'subject', 'request_date', 'start_time', 'end_time', 'format', 'note', 'area', 'price_etb', 'status', 'created_at'],
    requestSeeds.map((r) => [
      r.id, r.learner_name, r.learner_email, r.teacher_name, r.subject,
      r.request_date, r.start_time, r.end_time, r.format, r.note, r.area,
      r.price_etb, r.status, r.created_at,
    ]),
  )

  await insertRows(
    db,
    'rides',
    ['id', 'teacher_name', 'booking_ref', 'from_loc', 'to_loc', 'km', 'claim_etb', 'status', 'requested_at'],
    rides.map((r) => [
      r.id, r.teacherName, r.bookingRef, r.from, r.to, r.km, r.claimEtb,
      r.status, r.requestedAt,
    ]),
  )

  await insertRows(
    db,
    'payouts',
    ['id', 'teacher_name', 'amount_etb', 'period', 'status', 'method', 'created_at'],
    payouts.map((p) => [
      p.id, p.teacherName, p.amountEtb, p.period, p.status, p.method,
      p.createdAt,
    ]),
  )

  await insertRows(
    db,
    'materials',
    ['id', 'teacher_name', 'subject', 'title', 'kind', 'uploaded_at', 'next_due_at'],
    materials.map((m) => [
      m.id, m.teacherName, m.subject, m.title, m.kind, m.uploadedAt,
      m.nextDueAt,
    ]),
  )

  await insertRows(
    db,
    'audit_log',
    ['id', 'action', 'actor', 'target', 'acted_at'],
    auditLog.map((a) => [a.id, a.action, a.actor, a.target, a.at]),
  )

  const { rows: final } = await db.query('SELECT count(*) AS n FROM users')
  console.log(`[seed] done — ${final[0].n} directory users (no logins), sample domain data ready`)
  return true
}
