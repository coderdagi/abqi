import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { decidePayment, fetchMyBookings, type Booking } from '@/lib/bookings'
import { formatBookingTotal } from '@/lib/pricing'
import { paymentReferenceFromNote } from '@/lib/payment-config'
import { supabase } from '@/lib/supabase'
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
import { CoursePaymentsQueue } from './course-payments'

interface AuditRow {
  id: number
  actor_id: string
  action: string
  detail: {
    reference?: string
    amount_etb?: number
    child_name?: string
    teacher_name?: string
    reason?: string | null
  }
  created_at: string
}

function ageLabel(iso: string | null): { label: string; hours: number } {
  if (!iso) return { label: '—', hours: 0 }
  const hours = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3600000))
  return { label: hours < 1 ? '<1h' : `${hours}h`, hours }
}

export function AdminPayments() {
  const [queue, setQueue] = useState<Booking[]>([])
  const [parentNames, setParentNames] = useState<Record<string, string>>({})
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  async function load() {
    const result = await fetchMyBookings()
    const pending = result.bookings.filter(
      (b) => b.status === 'awaiting_verification' && b.paymentStatus === 'pending'
    )
    setQueue(pending)
    setError(result.error)
    setStatus(result.error ? 'error' : 'ready')
    const ids = [...new Set(pending.map((b) => b.parentId))]
    if (ids.length > 0) {
      const { data } = await supabase.from('profiles').select('id, name, username').in('id', ids)
      const names: Record<string, string> = {}
      for (const row of data ?? []) names[row.id] = row.name || row.username || ''
      setParentNames(names)
    }
    const { data: auditData } = await supabase
      .from('admin_audit_log')
      .select('id, actor_id, action, detail, created_at')
      .in('action', [
        'payment_approved',
        'payment_rejected',
        'course_payment_approved',
        'course_payment_rejected',
      ])
      .order('created_at', { ascending: false })
      .limit(20)
    setAudit((auditData as AuditRow[]) ?? [])
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function decide(booking: Booking, approve: boolean) {
    const reason = (reasons[booking.id] ?? '').trim()
    if (!approve && reason.length < 3) {
      toast.error('Write the reject reason first (student will see it).')
      return
    }
    setBusyId(booking.id)
    const { error: decideError } = await decidePayment(booking.id, approve, approve ? undefined : reason)
    setBusyId(null)
    if (decideError) {
      toast.error(`Could not ${approve ? 'approve' : 'reject'}: ${decideError}`)
      return
    }
    toast.success(approve ? 'Payment approved manually — booking confirmed.' : 'Payment rejected — student can submit a new reference.')
    load()
  }

  return (
    <>
      <AdminHeader title='Payments' subtitle='Manual approval only. Nothing is auto-approved.' />
      <PageMain>
        <div className='flex items-start gap-3 rounded-2xl border border-warning/30 bg-tint-butter/40 p-4 text-sm'>
          <ShieldCheck className='mt-0.5 size-4 shrink-0 text-warning' />
          <p>
            Check the real Telebirr/CBE account statement before approving.{' '}
            <span className='font-medium'>A screenshot alone is never proof.</span>{' '}
            Booking is confirmed only after you approve here. Every decision is audit-logged with who and when.
          </p>
        </div>
        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>Could not load the payment queue</p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={() => { setStatus('loading'); load() }}>Try again</Button>
          </div>
        )}
        {status === 'loading' ? (
          <Skeleton className='h-48 w-full rounded-2xl' />
        ) : (
          <div className='overflow-x-auto rounded-2xl border bg-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student / parent</TableHead>
                  <TableHead>Subject &amp; teacher</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method &amp; reference</TableHead>
                  <TableHead>Waiting</TableHead>
                  <TableHead className='text-end'>Manual decision</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {queue.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className='py-8 text-center text-muted-foreground'>
                      No payments pending manual approval.
                    </TableCell>
                  </TableRow>
                ) : (
                  queue.map((row) => {
                    const age = ageLabel(row.paymentSubmittedAt ?? row.createdAt)
                    const reference = row.paymentReference || paymentReferenceFromNote(row.note) || 'No reference saved'
                    return (
                      <TableRow key={row.id}>
                        <TableCell className='font-medium'>
                          {row.childName}
                          {parentNames[row.parentId] && (
                            <span className='block text-xs font-normal text-muted-foreground'>parent: {parentNames[row.parentId]}</span>
                          )}
                        </TableCell>
                        <TableCell className='text-muted-foreground'>{row.subject} · {row.teacherName}</TableCell>
                        <TableCell>{formatBookingTotal(row.priceEtb, row.unitPriceEtb, row.priceType, row.priceQuantity)}</TableCell>
                        <TableCell className='font-mono text-xs'>
                          {row.paymentMethod ? `${row.paymentMethod === 'cbe' ? 'CBE' : 'Telebirr'} · ` : ''}{reference}
                        </TableCell>
                        <TableCell>
                          <StatusBadge tone={age.hours >= 8 ? 'danger' : 'warning'}>{age.label}</StatusBadge>
                        </TableCell>
                        <TableCell>
                          <div className='flex flex-col items-end gap-2'>
                            <div className='flex justify-end gap-2'>
                              <Button size='sm' disabled={busyId === row.id} onClick={() => decide(row, true)}>Approve</Button>
                              <Button size='sm' variant='outline' disabled={busyId === row.id} onClick={() => decide(row, false)}>Reject</Button>
                            </div>
                            <Input
                              className='h-8 w-56 text-xs'
                              placeholder='Reject reason (required to reject)'
                              value={reasons[row.id] ?? ''}
                              onChange={(e) => setReasons((r) => ({ ...r, [row.id]: e.target.value }))}
                            />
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
        <CoursePaymentsQueue />
        <div className='rounded-2xl border bg-card p-4'>
          <p className='font-medium'>Recent payment decisions (audit log)</p>
          {audit.length === 0 ? (
            <p className='mt-1 text-sm text-muted-foreground'>No approvals or rejections yet.</p>
          ) : (
            <ul className='mt-2 space-y-1 text-sm text-muted-foreground'>
              {audit.map((row) => (
                <li key={row.id}>
                  {new Date(row.created_at).toLocaleString('en-GB')} — {row.action.endsWith('_approved') ? 'Approved' : 'Rejected'} ETB {row.detail.amount_etb ?? '?'} · {row.detail.child_name ?? ''} · ref {row.detail.reference ?? '—'}
                  {row.detail.reason ? ` · reason: ${row.detail.reason}` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      </PageMain>
    </>
  )
}
