import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  decideCoursePayment,
  fetchEnrollments,
  type Enrollment,
} from '@/lib/courses'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { StatusBadge } from './components'

function ageLabel(iso: string | null): { label: string; hours: number } {
  if (!iso) return { label: '—', hours: 0 }
  const hours = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / 3600000)
  )
  return { label: hours < 1 ? '<1h' : `${hours}h`, hours }
}

/**
 * Course enrolment payments waiting for manual admin approval — same
 * rule as booking payments: check the real Telebirr/CBE statement,
 * approve or reject with a reason, audit-logged, no self-approval.
 */
export function CoursePaymentsQueue() {
  const [queue, setQueue] = useState<Enrollment[]>([])
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { enrollments } = await fetchEnrollments()
    setQueue(enrollments.filter((e) => e.status === 'pending_verification'))
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount
    void load()
  }, [load])

  async function decide(enrollment: Enrollment, approve: boolean) {
    const reason = (reasons[enrollment.id] ?? '').trim()
    if (!approve && reason.length < 3) {
      toast.error('Write the reject reason first (student will see it).')
      return
    }
    setBusyId(enrollment.id)
    const { error } = await decideCoursePayment(
      enrollment.id,
      approve,
      approve ? undefined : reason
    )
    setBusyId(null)
    if (error) {
      toast.error(`Could not ${approve ? 'approve' : 'reject'}: ${error}`)
      return
    }
    toast.success(
      approve
        ? 'Course payment approved manually — student enrolled.'
        : 'Course payment rejected — student can submit a new reference.'
    )
    void load()
  }

  return (
    <div className='space-y-3'>
      <p className='font-medium'>Course payments pending manual approval</p>
      {queue.length === 0 ? (
        <p className='text-sm text-muted-foreground'>
          No course payments pending manual approval.
        </p>
      ) : (
        <div className='overflow-x-auto rounded-2xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Method &amp; reference</TableHead>
                <TableHead>Waiting</TableHead>
                <TableHead className='text-end'>Manual decision</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.map((row) => {
                const age = ageLabel(row.paymentSubmittedAt ?? row.createdAt)
                return (
                  <TableRow key={row.id}>
                    <TableCell className='font-medium'>
                      {row.studentName}
                    </TableCell>
                    <TableCell className='text-muted-foreground'>
                      {row.courseTitle}
                    </TableCell>
                    <TableCell>ETB {row.priceEtb.toLocaleString()}</TableCell>
                    <TableCell className='font-mono text-xs'>
                      {row.paymentMethod
                        ? `${row.paymentMethod === 'cbe' ? 'CBE' : 'Telebirr'} · `
                        : ''}
                      {row.paymentReference || 'No reference saved'}
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={age.hours >= 8 ? 'danger' : 'warning'}>
                        {age.label}
                      </StatusBadge>
                    </TableCell>
                    <TableCell>
                      <div className='flex flex-col items-end gap-2'>
                        <div className='flex justify-end gap-2'>
                          <Button
                            size='sm'
                            disabled={busyId === row.id}
                            onClick={() => decide(row, true)}
                          >
                            Approve
                          </Button>
                          <Button
                            size='sm'
                            variant='outline'
                            disabled={busyId === row.id}
                            onClick={() => decide(row, false)}
                          >
                            Reject
                          </Button>
                        </div>
                        <Input
                          className='h-8 w-56 text-xs'
                          placeholder='Reject reason (required to reject)'
                          value={reasons[row.id] ?? ''}
                          onChange={(e) =>
                            setReasons((r) => ({
                              ...r,
                              [row.id]: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
