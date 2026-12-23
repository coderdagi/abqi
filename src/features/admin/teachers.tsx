import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  VERIFICATION_DOCUMENTS_BUCKET,
  decideTeacherVerification,
  fetchVerificationQueue,
  signedTrustFileUrl,
  type TeacherVerification,
} from '@/lib/trust'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, StatusBadge } from './components'

const statusTone = {
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
} as const

type QueueState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: TeacherVerification[] }

/**
 * Real teacher-verification queue backed by `teacher_verifications`
 * (Phase 2 migration). Until that migration is applied this shows an
 * explicit unavailable state — never sample rows. Approving sets the
 * teacher's Verified badge (DB trigger + client belt-and-braces).
 */
export function AdminTeachers() {
  const [state, setState] = useState<QueueState>({ kind: 'loading' })
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  function load() {
    setState({ kind: 'loading' })
    fetchVerificationQueue().then((result) => {
      if (result.ok) setState({ kind: 'ready', rows: result.data })
      else if (result.unavailable) setState({ kind: 'unavailable' })
      else setState({ kind: 'error', message: result.error })
    })
  }

  useEffect(() => {
    let cancelled = false
    fetchVerificationQueue().then((result) => {
      if (cancelled) return
      if (result.ok) setState({ kind: 'ready', rows: result.data })
      else if (result.unavailable) setState({ kind: 'unavailable' })
      else setState({ kind: 'error', message: result.error })
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function openDocument(path: string | null) {
    if (!path) {
      toast.error('No document was uploaded with this application.')
      return
    }
    const result = await signedTrustFileUrl(
      VERIFICATION_DOCUMENTS_BUCKET,
      path
    )
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    window.open(result.data, '_blank', 'noopener,noreferrer')
  }

  async function decide(
    row: TeacherVerification,
    decision: 'approved' | 'rejected'
  ) {
    const note = (notes[row.id] ?? '').trim()
    if (decision === 'rejected' && note.length < 3) {
      toast.error('Rejections must include a reason for the teacher.')
      return
    }
    setBusyId(row.id)
    const result = await decideTeacherVerification(
      row.id,
      decision,
      note || undefined
    )
    setBusyId(null)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(
      decision === 'approved'
        ? 'Teacher approved — Verified badge set.'
        : 'Application rejected with reason saved.'
    )
    load()
  }

  return (
    <>
      <AdminHeader
        title='Teachers'
        subtitle='Verification queue — review ID, credential and exam score before granting the Verified badge.'
      />
      <PageMain>
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          Approval checks: ID and credentials, subject exam (pass mark 70%,
          retry after 30 days) and subject list. The exam score is
          self-reported practice data — documents decide. Rejections must
          include a reason.
        </div>

        {state.kind === 'loading' && (
          <Skeleton className='h-48 w-full rounded-2xl' />
        )}

        {state.kind === 'unavailable' && (
          <div className='rounded-2xl border border-warning/30 bg-tint-butter/40 p-4 text-sm'>
            <p className='font-medium'>Verification queue not available yet</p>
            <p className='mt-1 text-muted-foreground'>
              The Phase 2 trust-loop migration has not been applied to this
              Supabase project, so there is no real queue to show. Apply{' '}
              <code>20261223120100_trust_loop_tables_storage.sql</code> (see{' '}
              <code>supabase/README.md</code>) — until then teachers cannot
              submit documents in-app and no new Verified badges should be
              granted by hand.
            </p>
          </div>
        )}

        {state.kind === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load the verification queue
            </p>
            <p className='mt-1 text-muted-foreground'>{state.message}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {state.kind === 'ready' && (
          <div className='overflow-x-auto rounded-2xl border bg-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Teacher</TableHead>
                  <TableHead>Subjects</TableHead>
                  <TableHead>Exam</TableHead>
                  <TableHead>Documents</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Review note</TableHead>
                  <TableHead className='text-end'>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className='py-8 text-center text-muted-foreground'
                    >
                      No verification applications yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  state.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className='font-mono text-xs'>
                        {row.teacherId.slice(0, 8)}…
                        <span className='block font-sans text-muted-foreground'>
                          {new Date(row.submittedAt).toLocaleDateString(
                            'en-GB'
                          )}
                        </span>
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {row.subjects.join(', ') || '—'}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {row.examScore === null
                          ? 'Not taken'
                          : `${row.examScore}%${row.examScore >= 70 ? ' · passed' : ' · below pass mark'}`}
                      </TableCell>
                      <TableCell>
                        <div className='flex flex-wrap gap-1'>
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => openDocument(row.documentPath)}
                          >
                            ID
                          </Button>
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => openDocument(row.credentialPath)}
                          >
                            Credential
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={statusTone[row.status]}>
                          {row.status}
                        </StatusBadge>
                      </TableCell>
                      <TableCell>
                        {row.status === 'pending' ? (
                          <Input
                            value={notes[row.id] ?? ''}
                            onChange={(event) =>
                              setNotes((prev) => ({
                                ...prev,
                                [row.id]: event.target.value,
                              }))
                            }
                            placeholder='Reason (required to reject)'
                            aria-label='Review note'
                            className='min-w-40'
                          />
                        ) : (
                          <span className='text-muted-foreground'>
                            {row.reviewNote ?? '—'}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className='flex justify-end gap-2'>
                          <Button
                            size='sm'
                            onClick={() => decide(row, 'approved')}
                            disabled={
                              row.status !== 'pending' || busyId === row.id
                            }
                          >
                            Approve
                          </Button>
                          <Button
                            size='sm'
                            variant='outline'
                            onClick={() => decide(row, 'rejected')}
                            disabled={
                              row.status !== 'pending' || busyId === row.id
                            }
                          >
                            Reject
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </PageMain>
    </>
  )
}
