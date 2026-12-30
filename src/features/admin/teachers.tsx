import { useEffect, useState } from 'react'
import { Eye, Lock } from 'lucide-react'
import { toast } from 'sonner'
import { fetchTeachers, type Teacher } from '@/lib/teachers'
import { formatPrice } from '@/lib/pricing'
import {
  completionPercent,
  decideTeacherVerification,
  fetchAllDocuments,
  signedDocumentUrl,
  verificationChecklist,
  type TeacherDocument,
} from '@/lib/teacher-verification'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, StatusBadge } from './components'

const STATUS_LABEL: Record<string, string> = {
  missing: 'not submitted',
  pending: 'pending review',
  verified: 'verified',
  rejected: 'rejected',
}

const DOC_LABEL: Record<string, string> = {
  id_front: 'ID — front',
  id_back: 'ID — back',
  selfie_id: 'Selfie holding ID',
  cv: 'CV',
  certificate: 'Certificate',
  other: 'Other document',
}

/**
 * Admin teacher verification review: real teachers + their private
 * documents (signed URLs, staff only). Verify only a submitted
 * (pending) teacher; reject/revoke needs a reason the teacher sees.
 * Decisions are audit-logged and notify the teacher in-app + Telegram.
 */
export function AdminTeachers() {
  const [teachers, setTeachers] = useState<Teacher[]>([])
  const [documents, setDocuments] = useState<TeacherDocument[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  )
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [deciding, setDeciding] = useState(false)

  async function load() {
    const [teacherResult, docResult] = await Promise.all([
      fetchTeachers(),
      fetchAllDocuments(),
    ])
    setTeachers(teacherResult.teachers)
    setDocuments(docResult.documents)
    const loadError = teacherResult.error ?? docResult.error
    setError(loadError)
    setStatus(loadError ? 'error' : 'ready')
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchTeachers(), fetchAllDocuments()]).then(
      ([teacherResult, docResult]) => {
        if (cancelled) return
        setTeachers(teacherResult.teachers)
        setDocuments(docResult.documents)
        const loadError = teacherResult.error ?? docResult.error
        setError(loadError)
        setStatus(loadError ? 'error' : 'ready')
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  const docsFor = (teacher: Teacher) =>
    documents.filter((d) => d.teacherId === teacher.userId)
  const selected = teachers.find((t) => t.id === selectedId) ?? null
  const pendingCount = teachers.filter(
    (t) => t.verificationStatus === 'pending'
  ).length

  async function decide(teacher: Teacher, approve: boolean) {
    if (!approve && reason.trim().length < 3) {
      toast.error('Give a reason when rejecting a teacher.')
      return
    }
    setDeciding(true)
    const result = await decideTeacherVerification(
      teacher.userId,
      approve,
      approve ? undefined : reason
    )
    setDeciding(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success(
      approve
        ? `${teacher.name} verified — profile and ads are public.`
        : `${teacher.name} rejected — reason sent to the teacher.`
    )
    setReason('')
    setStatus('loading')
    await load()
  }

  async function viewDoc(doc: TeacherDocument) {
    const result = await signedDocumentUrl(doc)
    if (result.error || !result.url) {
      toast.error(result.error ?? 'Could not open document.')
      return
    }
    window.open(result.url, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <AdminHeader
        title='Teachers'
        subtitle='Verification review: profile completion, private documents, verify or reject with a reason.'
      />
      <PageMain>
        <div className='flex items-start gap-2 rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          <Lock className='mt-0.5 size-4 shrink-0' />
          <span>
            Documents are private (staff only, signed links). A teacher is
            public — directory and course ads — only after you verify them.
            {pendingCount > 0
              ? ` ${pendingCount} teacher${pendingCount === 1 ? '' : 's'} waiting for review.`
              : ' Nobody is waiting for review right now.'}
          </span>
        </div>

        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load teachers
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button
              className='mt-2'
              size='sm'
              variant='outline'
              onClick={() => {
                setStatus('loading')
                load()
              }}
            >
              Try again
            </Button>
          </div>
        )}

        {status === 'loading' ? (
          <Skeleton className='h-48 w-full rounded-2xl' />
        ) : (
          <div className='overflow-x-auto rounded-2xl border bg-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Teacher</TableHead>
                  <TableHead>Subjects</TableHead>
                  <TableHead>Area</TableHead>
                  <TableHead>Price</TableHead>
                  <TableHead>Complete</TableHead>
                  <TableHead>Documents</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className='text-end'>Review</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {teachers.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className='py-8 text-center text-muted-foreground'
                    >
                      No teachers yet. When a teacher registers, completes
                      their profile and submits documents, they will appear
                      here.
                    </TableCell>
                  </TableRow>
                ) : (
                  teachers.map((teacher) => {
                    const docs = docsFor(teacher)
                    const percent = completionPercent(
                      verificationChecklist(teacher, docs)
                    )
                    return (
                      <TableRow key={teacher.id}>
                        <TableCell className='font-medium'>
                          {teacher.name}
                        </TableCell>
                        <TableCell className='text-muted-foreground'>
                          {teacher.subjects.length > 0
                            ? teacher.subjects.join(', ')
                            : '—'}
                        </TableCell>
                        <TableCell className='text-muted-foreground'>
                          {teacher.area || '—'}
                        </TableCell>
                        <TableCell>
                          {teacher.priceEtb > 0
                            ? formatPrice(teacher.priceEtb, teacher.priceType)
                            : '—'}
                        </TableCell>
                        <TableCell>{percent}%</TableCell>
                        <TableCell className='text-muted-foreground'>
                          {docs.length} file{docs.length === 1 ? '' : 's'}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            tone={
                              teacher.verificationStatus === 'verified'
                                ? 'success'
                                : teacher.verificationStatus === 'pending'
                                  ? 'warning'
                                  : teacher.verificationStatus === 'rejected'
                                    ? 'danger'
                                    : 'muted'
                            }
                          >
                            {STATUS_LABEL[teacher.verificationStatus]}
                          </StatusBadge>
                        </TableCell>
                        <TableCell>
                          <div className='flex justify-end'>
                            <Button
                              size='sm'
                              variant={
                                selectedId === teacher.id
                                  ? 'default'
                                  : 'outline'
                              }
                              onClick={() => {
                                setSelectedId(
                                  selectedId === teacher.id ? null : teacher.id
                                )
                                setReason('')
                              }}
                            >
                              {selectedId === teacher.id ? 'Close' : 'Review'}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}

        {selected && status === 'ready' && (
          <section className='space-y-4 rounded-2xl border bg-card p-4'>
            <div>
              <h2 className='text-lg font-semibold'>
                {selected.name} — {STATUS_LABEL[selected.verificationStatus]}
              </h2>
              <p className='mt-1 text-sm text-muted-foreground'>
                {selected.subjects.join(', ') || 'No subjects'} ·{' '}
                {selected.grades || 'No grades'} ·{' '}
                {selected.area || 'No area'} ·{' '}
                {selected.online && selected.inPerson
                  ? 'Online + in-person'
                  : selected.online
                    ? 'Online'
                    : selected.inPerson
                      ? 'In-person'
                      : 'No format'}{' '}
                · {formatPrice(selected.priceEtb, selected.priceType)}
              </p>
              {selected.bio && (
                <p className='mt-2 text-sm whitespace-pre-line'>
                  {selected.bio}
                </p>
              )}
              <p className='mt-2 text-xs text-muted-foreground'>
                Completion:{' '}
                {completionPercent(
                  verificationChecklist(selected, docsFor(selected))
                )}
                %
                {selected.verificationSubmittedAt
                  ? ` · Submitted ${new Date(
                      selected.verificationSubmittedAt
                    ).toLocaleString()}`
                  : ''}
                {selected.verificationReviewedAt
                  ? ` · Reviewed ${new Date(
                      selected.verificationReviewedAt
                    ).toLocaleString()}`
                  : ''}
              </p>
              {selected.verificationStatus === 'rejected' &&
                selected.verificationRejectionReason && (
                  <p className='mt-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm'>
                    Rejection reason: {selected.verificationRejectionReason}
                  </p>
                )}
              {verificationChecklist(selected, docsFor(selected)).some(
                (item) => !item.done
              ) && (
                <p className='mt-2 text-sm text-muted-foreground'>
                  Still missing:{' '}
                  {verificationChecklist(selected, docsFor(selected))
                    .filter((item) => !item.done)
                    .map((item) => item.key.replaceAll('_', ' '))
                    .join(', ')}
                </p>
              )}
            </div>

            <div className='space-y-2'>
              <h3 className='font-medium'>Documents (private)</h3>
              {docsFor(selected).length === 0 ? (
                <p className='text-sm text-muted-foreground'>
                  No documents uploaded yet.
                </p>
              ) : (
                docsFor(selected).map((doc) => (
                  <div
                    key={doc.id}
                    className='flex flex-wrap items-center gap-2 rounded-xl border p-3'
                  >
                    <div className='min-w-0 flex-1'>
                      <p className='text-sm font-medium'>
                        {DOC_LABEL[doc.docType] ?? doc.docType}
                      </p>
                      <p className='truncate text-xs text-muted-foreground'>
                        {doc.fileName} · {(doc.sizeBytes / 1024).toFixed(0)}{' '}
                        KB · {doc.status} ·{' '}
                        {new Date(doc.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => viewDoc(doc)}
                    >
                      <Eye className='size-4' /> View
                    </Button>
                  </div>
                ))
              )}
            </div>

            {(selected.verificationStatus === 'pending' ||
              selected.verificationStatus === 'verified') && (
              <div className='space-y-2'>
                <label
                  htmlFor='reject-reason'
                  className='text-sm font-medium'
                >
                  Reason (required to reject
                  {selected.verificationStatus === 'verified'
                    ? ' / revoke verification'
                    : ''}
                  ; the teacher sees it)
                </label>
                <Textarea
                  id='reject-reason'
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder='e.g. ID photo is blurry — upload a clear front and back photo.'
                  rows={3}
                />
                <div className='flex flex-wrap gap-2'>
                  {selected.verificationStatus === 'pending' && (
                    <Button
                      disabled={deciding}
                      onClick={() => decide(selected, true)}
                    >
                      Verify teacher
                    </Button>
                  )}
                  <Button
                    variant='destructive'
                    disabled={deciding || reason.trim().length < 3}
                    onClick={() => decide(selected, false)}
                  >
                    {selected.verificationStatus === 'verified'
                      ? 'Revoke verification'
                      : 'Reject'}
                  </Button>
                </div>
              </div>
            )}
            {selected.verificationStatus === 'missing' && (
              <p className='text-sm text-muted-foreground'>
                This teacher has not submitted yet. They must complete their
                profile, upload ID front/back, a selfie holding their ID and
                a CV, then tap Submit for review on their Verification page.
              </p>
            )}
          </section>
        )}
      </PageMain>
    </>
  )
}
