import { useState } from 'react'
import { demoOnlyAction } from '@/lib/mutate'
import {
  BookOpen,
  Clock,
  GraduationCap,
  ShieldCheck,
  Users,
  Video,
  Edit,
  FileText,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  getCourses,
  getCoursesForTeacher,
  getStudentsForCourse,
  getTeacherIdForUser,
  type Course,
} from '@/lib/db'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PageHero } from '@/components/dashboard/page-hero'

function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function CoursesPage() {
  const { auth } = useAuthStore()
  const user = auth.user
  const role = (user?.role[0] ?? 'learner') as string
  const teacherId = user ? getTeacherIdForUser(user.email) : undefined

  const [editing, setEditing] = useState<Course | null>(null)
  const [form, setForm] = useState({
    name: '',
    description: '',
    subject: '',
    grades: '',
    priceEtb: '',
    format: 'Online' as 'Online' | 'In person',
    area: '',
  })

  const allCourses = getCourses()
  const myCourses =
    role === 'teacher' ? getCoursesForTeacher(teacherId ?? '') : allCourses
  const activeCourses = allCourses.filter((c) => c.isActive)

  function startEdit(course: Course | null) {
    setEditing(course)
    if (course) {
      setForm({
        name: course.name,
        description: course.description ?? '',
        subject: course.subject,
        grades: course.grades,
        priceEtb: String(course.priceEtb),
        format: course.format,
        area: course.area ?? '',
      })
    } else {
      setForm({
        name: '',
        description: '',
        subject: '',
        grades: '',
        priceEtb: '',
        format: 'Online',
        area: '',
      })
    }
  }

  function saveCourse() {
    if (!form.name || !form.subject) {
      return toast.error('Course name and subject are required.')
    }
    if (editing) {
      demoOnlyAction(`Course "${form.name}" updated`)
    } else {
      demoOnlyAction(`Course "${form.name}" created`)
    }
    setEditing(null)
  }

  function deleteCourse() {
    if (window.confirm('Delete this course? This cannot be undone.')) {
      demoOnlyAction('Course deleted')
    }
  }

  return (
    <>
      <PageHero art='learning'>
        <div className='flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
          <div>
            <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
              Courses
            </p>
            <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
              {role === 'teacher' ? 'My Courses' : 'Available Courses'}
            </h1>
            <p className='mt-1 text-sm text-muted-foreground'>
              {role === 'teacher'
                ? 'Set your course name, CV, and details. Manage your students.'
                : 'Browse and enroll in courses offered by teachers.'}
            </p>
          </div>
          {role === 'teacher' && (
            <Button onClick={() => startEdit(null)}>
              <FileText className='me-1 size-4' /> New course
            </Button>
          )}
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {editing && (
          <CourseEditor
            course={editing}
            onSave={saveCourse}
            onCancel={() => setEditing(null)}
            initialForm={form}
            onFormChange={setForm}
          />
        )}
        <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {activeCourses.length === 0 ? (
            <div className='col-span-full rounded-2xl border bg-card p-16 text-center'>
              <BookOpen className='mx-auto size-8 text-muted-foreground' />
              <p className='mt-3 font-medium'>No courses available</p>
              <p className='mt-1 text-sm text-muted-foreground'>
                Teachers can create courses from their dashboard.
              </p>
            </div>
          ) : (
            activeCourses.map((course) => {
              const isMine =
                role === 'teacher' && course.teacherId === teacherId
              const students = getStudentsForCourse(course.id)
              return (
                <CourseCard
                  key={course.id}
                  course={course}
                  studentCount={students.length}
                  isMine={isMine}
                  onEdit={startEdit}
                  onDelete={deleteCourse}
                />
              )
            })
          )}
        </div>

        {role === 'teacher' && teacherId && (
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Users className='size-4 text-teal' /> Teacher dashboard
              </CardTitle>
            </CardHeader>
            <CardContent className='p-5'>
              <div className='grid gap-4 sm:grid-cols-2 xl:grid-cols-4'>
                <StatCard
                  label='Courses'
                  value={myCourses.length}
                  icon={GraduationCap}
                />
                <StatCard
                  label='Total students'
                  value={myCourses.reduce(
                    (sum, c) => sum + getStudentsForCourse(c.id).length,
                    0
                  )}
                  icon={Users}
                />
                <StatCard label='Lessons' value={0} icon={Clock} />
                <StatCard
                  label='Attendance rate'
                  value='92%'
                  icon={ShieldCheck}
                  className='text-success'
                />
              </div>
            </CardContent>
          </Card>
        )}

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Demo sample data — not your real figures yet
        </p>
      </main>
    </>
  )
}

function StatCard({
  label,
  value,
  icon: Icon,
  className,
}: {
  label: string
  value: string | number
  icon: React.ElementType
  className?: string
}) {
  return (
    <Card>
      <CardContent className='flex items-center gap-4 p-5'>
        <div
          className={`grid size-10 shrink-0 place-items-center rounded-xl ${className ?? 'bg-primary/10 text-primary'}`}
        >
          <Icon className='size-5' />
        </div>
        <div>
          <p className='text-sm text-muted-foreground'>{label}</p>
          <p className='mt-1 text-2xl font-semibold'>{value}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function CourseCard({
  course,
  studentCount,
  isMine,
  onEdit,
  onDelete,
}: {
  course: Course
  studentCount: number
  isMine: boolean
  onEdit: (course: Course | null) => void
  onDelete: () => void
}) {
  return (
    <Card className='overflow-hidden border bg-card'>
      <CardContent className='p-5'>
        <div className='mb-4 flex flex-wrap items-start justify-between gap-3'>
          <div>
            <Badge variant='secondary' className='mb-2 text-xs'>
              {course.subject}
            </Badge>
            <Badge
              variant={course.format === 'Online' ? 'default' : 'outline'}
              className='text-xs'
            >
              {course.format}
            </Badge>
            {course.isActive ? (
              <Badge variant='success' className='text-xs'>
                Active
              </Badge>
            ) : (
              <Badge variant='destructive' className='text-xs'>
                Inactive
              </Badge>
            )}
          </div>
          <div className='flex gap-1'>
            {isMine ? (
              <Button
                size='sm'
                variant='outline'
                onClick={() => onEdit(course)}
              >
                <Edit className='me-1 size-4' /> Edit
              </Button>
            ) : null}
            <Button size='sm' onClick={onDelete} variant='outline'>
              <FileText className='me-1 size-4' /> View
            </Button>
          </div>
        </div>

        <h3 className='text-lg font-semibold'>{course.name}</h3>
        <p className='mt-1 line-clamp-2 text-sm leading-5 text-muted-foreground'>
          {course.description ?? 'No description added yet.'}
        </p>

        <div className='mt-4 flex items-center justify-between gap-3 text-sm text-muted-foreground'>
          <div className='flex items-center gap-1'>
            <Users className='size-3.5' /> {studentCount} student
            {studentCount !== 1 ? 's' : ''}
          </div>
          <div className='flex items-center gap-1'>
            <span className='font-medium'>ETB {course.priceEtb}</span>
            <span>/ lesson</span>
          </div>
          <div className='flex items-center gap-1'>
            <Video className='size-3.5' /> {course.format}
          </div>
          {course.area && (
            <div className='flex items-center gap-1'>
              <span className='font-medium'>{course.area}</span>
            </div>
          )}
        </div>

        {isMine && (
          <div className='mt-4 flex gap-2 border-t pt-4'>
            <Button size='sm' variant='outline' onClick={() => onEdit(course)}>
              <Edit className='me-1 size-4' /> Edit course details
            </Button>
            <Button size='sm' variant='outline' onClick={onDelete}>
              Delete course
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function CourseEditor({
  course,
  onSave,
  onCancel,
  initialForm,
  onFormChange,
}: {
  course: Course | null
  onSave: () => void
  onCancel: () => void
  initialForm: {
    name: string
    description: string
    subject: string
    grades: string
    priceEtb: string
    format: 'Online' | 'In person'
    area: string
  }
  onFormChange: (v: {
    name: string
    description: string
    subject: string
    grades: string
    priceEtb: string
    format: 'Online' | 'In person'
    area: string
  }) => void
}) {
  const [form] = useState(initialForm)

  const subjects = [
    'Mathematics',
    'Physics',
    'Chemistry',
    'Biology',
    'English',
    'Psychology',
    'Guitar',
    'Music theory',
    'Homework help',
  ]

  return (
    <Card className='overflow-hidden'>
      <CardHeader>
        <CardTitle className='flex items-center gap-2'>
          {course ? 'Edit course' : 'Create new course'}
        </CardTitle>
        <p className='text-sm text-muted-foreground'>
          Set your course name, description, CV details, and pricing.
        </p>
      </CardHeader>
      <CardContent className='space-y-4 p-5'>
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          <div className='space-y-1.5'>
            <label className='text-sm font-medium'>Course name</label>
            <Input
              value={form.name}
              onChange={(e) => onFormChange({ ...form, name: e.target.value })}
              placeholder='e.g. Mathematics — National Exam Prep'
            />
          </div>
          <div className='space-y-1.5'>
            <label className='text-sm font-medium'>Subject</label>
            <select
              className='block w-full rounded-xl border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none'
              value={form.subject}
              onChange={(e) =>
                onFormChange({ ...form, subject: e.target.value as string })
              }
            >
              {subjects.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className='space-y-1.5'>
            <label className='text-sm font-medium'>Grades</label>
            <Input
              value={form.grades}
              onChange={(e) =>
                onFormChange({ ...form, grades: e.target.value })
              }
              placeholder='e.g. Grades 6–12'
            />
          </div>
          <div className='space-y-1.5'>
            <label className='text-sm font-medium'>Price (ETB)</label>
            <Input
              type='number'
              value={form.priceEtb}
              onChange={(e) =>
                onFormChange({ ...form, priceEtb: e.target.value })
              }
              placeholder='450'
            />
          </div>
          <div className='flex items-end space-y-1.5'>
            <label className='text-sm font-medium'>Format</label>
            <div className='flex gap-2'>
              {(['Online', 'In person'] as const).map((f) => (
                <button
                  key={f}
                  type='button'
                  onClick={() => onFormChange({ ...form, format: f })}
                  className={cn(
                    'flex-1 rounded-xl border px-3 py-2 text-sm capitalize transition-colors',
                    form.format === f
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground'
                  )}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
          <div className='space-y-1.5 sm:col-span-2 lg:col-span-3'>
            <label className='text-sm font-medium'>Area (Addis Ababa)</label>
            <Input
              value={form.area}
              onChange={(e) => onFormChange({ ...form, area: e.target.value })}
              placeholder='e.g. Bole, Kazanchis'
            />
          </div>
          <div className='space-y-1.5 sm:col-span-2 lg:col-span-3'>
            <label className='text-sm font-medium'>
              Description / CV details
            </label>
            <Textarea
              value={form.description}
              onChange={(e) =>
                onFormChange({ ...form, description: e.target.value })
              }
              rows={4}
              placeholder='Tell students about your teaching approach, qualifications, and experience…'
            />
          </div>
        </div>

        <div className='flex justify-end gap-2 border-t pt-4'>
          <Button variant='outline' onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onSave}>
            {course ? 'Update course' : 'Create course'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
