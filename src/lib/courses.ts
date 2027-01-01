/**
 * Real courses + enrolments — backed by `public.courses` and
 * `public.course_enrollments` in Supabase.
 *
 * Public (signed-in) sees active courses of verified, enabled teachers
 * only (same rule as teacher ads). Enrolling, sending a payment
 * reference and cancelling go through RPCs; approving a course payment
 * is manual admin/owner only via decide_course_payment() — the same
 * manual-approval rule as booking payments, audit-logged, with
 * self-approval blocked in the database.
 */
import { avatarOrDefault, bannerForSubject } from './default-images'
import { supabase } from './supabase'

export type CourseFormat = 'online' | 'in-person' | 'both'
export type CourseStatus = 'draft' | 'active' | 'paused'
export type EnrollmentStatus =
  | 'awaiting_payment'
  | 'pending_verification'
  | 'enrolled'
  | 'rejected'
  | 'cancelled'

export interface Course {
  id: string
  teacherId: string
  teacherName: string
  teacherAvatar: string
  title: string
  subject: string
  description: string
  level: string
  format: CourseFormat
  area: string
  priceEtb: number
  lessonsCount: number | null
  startsOn: string | null
  capacity: number | null
  status: CourseStatus
  banner: string
  createdAt: string
}

export interface CourseInput {
  title: string
  subject: string
  description: string
  level: string
  format: CourseFormat
  area: string
  priceEtb: number
  lessonsCount: number | null
  startsOn: string | null
  capacity: number | null
  status: CourseStatus
}

export interface Enrollment {
  id: string
  courseId: string
  courseTitle: string
  learnerId: string
  childId: string | null
  studentName: string
  status: EnrollmentStatus
  priceEtb: number
  paymentStatus: 'unpaid' | 'pending' | 'approved' | 'rejected'
  paymentReference: string
  paymentMethod: string
  paymentSubmittedAt: string | null
  paymentRejectReason: string
  createdAt: string
}

interface CourseRow {
  id: string
  teacher_id: string
  title: string
  subject: string
  description: string
  level: string
  format: CourseFormat
  area: string
  price_etb: number
  lessons_count: number | null
  starts_on: string | null
  capacity: number | null
  status: CourseStatus
  created_at: string
}

interface EnrollmentRow {
  id: string
  course_id: string
  learner_id: string
  child_id: string | null
  student_name: string
  status: EnrollmentStatus
  price_etb: number
  payment_status: Enrollment['paymentStatus']
  payment_reference: string | null
  payment_method: string | null
  payment_submitted_at: string | null
  payment_reject_reason: string | null
  created_at: string
}

async function toCourses(rows: CourseRow[]): Promise<Course[]> {
  const ids = [...new Set(rows.map((r) => r.teacher_id))]
  const names = new Map<string, { name: string; avatar: string }>()
  if (ids.length) {
    const { data } = await supabase
      .from('public_teacher_profiles')
      .select('id,name,avatar_url')
      .in('id', ids)
    for (const p of data ?? []) {
      names.set(p.id as string, {
        name: (p.name as string) || 'Abqi teacher',
        avatar: (p.avatar_url as string) || '',
      })
    }
    const missing = ids.filter((id) => !names.has(id))
    if (missing.length) {
      const { data: teachers } = await supabase
        .from('teachers')
        .select('user_id,name')
        .in('user_id', missing)
      for (const t of teachers ?? []) {
        names.set(t.user_id as string, {
          name: (t.name as string) || 'Abqi teacher',
          avatar: '',
        })
      }
    }
  }
  return rows.map((row) => {
    const teacher = names.get(row.teacher_id)
    return {
      id: row.id,
      teacherId: row.teacher_id,
      teacherName: teacher?.name ?? 'Abqi teacher',
      teacherAvatar: avatarOrDefault(teacher?.avatar, row.teacher_id),
      title: row.title,
      subject: row.subject,
      description: row.description,
      level: row.level,
      format: row.format,
      area: row.area,
      priceEtb: row.price_etb,
      lessonsCount: row.lessons_count,
      startsOn: row.starts_on,
      capacity: row.capacity,
      status: row.status,
      banner: bannerForSubject(row.subject),
      createdAt: row.created_at,
    }
  })
}

function toEnrollment(
  row: EnrollmentRow,
  titles: Map<string, string>
): Enrollment {
  return {
    id: row.id,
    courseId: row.course_id,
    courseTitle: titles.get(row.course_id) ?? 'Course',
    learnerId: row.learner_id,
    childId: row.child_id,
    studentName: row.student_name,
    status: row.status,
    priceEtb: row.price_etb,
    paymentStatus: row.payment_status,
    paymentReference: row.payment_reference ?? '',
    paymentMethod: row.payment_method ?? '',
    paymentSubmittedAt: row.payment_submitted_at,
    paymentRejectReason: row.payment_reject_reason ?? '',
    createdAt: row.created_at,
  }
}

async function toEnrollments(rows: EnrollmentRow[]): Promise<Enrollment[]> {
  const ids = [...new Set(rows.map((r) => r.course_id))]
  const titles = new Map<string, string>()
  if (ids.length) {
    const { data } = await supabase
      .from('courses')
      .select('id,title')
      .in('id', ids)
    for (const c of data ?? []) titles.set(c.id as string, c.title as string)
  }
  return rows.map((row) => toEnrollment(row, titles))
}

/** Active courses of verified teachers (RLS), newest first. */
export async function fetchCourses(): Promise<{
  courses: Course[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('courses')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return { courses: [], error: error.message }
  return { courses: await toCourses(data as CourseRow[]), error: null }
}

/** Own courses (any status) for a teacher; all courses for staff. */
export async function fetchManageableCourses(): Promise<{
  courses: Course[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('courses')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return { courses: [], error: error.message }
  return { courses: await toCourses(data as CourseRow[]), error: null }
}

function toRow(input: CourseInput) {
  return {
    title: input.title.trim(),
    subject: input.subject,
    description: input.description.trim(),
    level: input.level.trim(),
    format: input.format,
    area: input.area.trim(),
    price_etb: input.priceEtb,
    lessons_count: input.lessonsCount,
    starts_on: input.startsOn,
    capacity: input.capacity,
    status: input.status,
  }
}

export async function createCourse(
  input: CourseInput
): Promise<{ error: string | null }> {
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return { error: 'Sign in as a teacher first.' }
  const { error } = await supabase
    .from('courses')
    .insert({ ...toRow(input), teacher_id: auth.user.id })
  return { error: error?.message ?? null }
}

export async function updateCourse(
  id: string,
  input: CourseInput
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('courses')
    .update(toRow(input))
    .eq('id', id)
  return { error: error?.message ?? null }
}

export async function setCourseStatus(
  id: string,
  status: CourseStatus
): Promise<{ error: string | null }> {
  const { error } = await supabase
    .from('courses')
    .update({ status })
    .eq('id', id)
  return { error: error?.message ?? null }
}

export async function deleteCourse(
  id: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.from('courses').delete().eq('id', id)
  return {
    error: error
      ? 'This course has enrolments, so it cannot be deleted. Pause it instead.'
      : null,
  }
}

/** Enrolments the signed-in user may see (own, own-course, or staff). */
export async function fetchEnrollments(): Promise<{
  enrollments: Enrollment[]
  error: string | null
}> {
  const { data, error } = await supabase
    .from('course_enrollments')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500)
  if (error) return { enrollments: [], error: error.message }
  return {
    enrollments: await toEnrollments(data as EnrollmentRow[]),
    error: null,
  }
}

export async function enrolInCourse(
  courseId: string,
  childId: string | null
): Promise<{ enrollment: Enrollment | null; error: string | null }> {
  const { data, error } = await supabase.rpc('enrol_in_course', {
    p_course_id: courseId,
    p_child_id: childId,
  })
  if (error) return { enrollment: null, error: error.message }
  const [enrollment] = await toEnrollments([data as EnrollmentRow])
  return { enrollment, error: null }
}

export async function submitCoursePayment(
  enrollmentId: string,
  reference: string,
  method: 'telebirr' | 'cbe'
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('submit_course_payment', {
    p_enrollment_id: enrollmentId,
    p_reference: reference.trim(),
    p_method: method,
  })
  return { error: error?.message ?? null }
}

/** Admin/owner ONLY: manual approve/reject of a course payment. */
export async function decideCoursePayment(
  enrollmentId: string,
  approve: boolean,
  reason?: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('decide_course_payment', {
    p_enrollment_id: enrollmentId,
    p_approve: approve,
    p_reason: reason?.trim() ? reason.trim() : null,
  })
  return { error: error?.message ?? null }
}

export async function cancelEnrollment(
  enrollmentId: string
): Promise<{ error: string | null }> {
  const { error } = await supabase.rpc('cancel_course_enrollment', {
    p_enrollment_id: enrollmentId,
  })
  return { error: error?.message ?? null }
}
