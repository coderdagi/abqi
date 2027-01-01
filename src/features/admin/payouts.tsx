import { useCallback, useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { decidePayout, fetchPayouts, type Payout } from '@/lib/payouts'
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
import { AdminHeader, PageMain, StatCard, StatusBadge } from './components'

function etb(value: number) {
  return `ETB ${value.toLocaleString()}`
}

const tone = {
  requested: 'warning',
  paid: 'success',
  rejected: 'danger',
  cancelled: 'muted',
} as const

export function AdminPayouts() {
  const [payouts, setPayouts] = useState<Payout[]>([])
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const result = await fetchPayouts()
    setPayouts(result.payouts)
    setError(result.error)
    setStatus(result.error ? 'error' : 'ready')
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount, same pattern as other data pages
    void load()
  }, [load])

  async function decide(payout: Payout, paid: boolean) {
    const value = (inputs[payout.id] ?? '').trim()
    if (value.length < 3) {
      toast.error(
        paid
          ? 'Send the money first, then enter the transfer reference.'
          : 'Write the reject reason first (teacher will see it).'
      )
      return
    }
    setBusyId(payout.id)
    const { error: decideError } = await decidePayout(payout.id, paid, value)
    setBusyId(null)
    if (decideError) {
      toast.error(decideError)
      return
    }
    toast.success(paid ? 'Payout marked paid.' : 'Payout rejected.')
    void load()
  }

  const waiting = payouts.filter((p) => p.status === 'requested')
  const paidTotal = payouts
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.amountEtb, 0)
  const waitingTotal = waiting.reduce((sum, p) => sum + p.amountEtb, 0)

  return (
    <>
      <AdminHeader
        title='Payouts'
        subtitle='Teacher earnings from admin-approved payments. Send the money, then mark paid with the transfer reference.'
      />
      <PageMain>
        <div className='flex items-start gap-3 rounded-2xl border border-warning/30 bg-tint-butter/40 p-4 text-sm'>
          <ShieldCheck className='mt-0.5 size-4 shrink-0 text-warning' />
          <p>
            A payout request can never be more than the teacher&apos;s available
            earnings (approved lesson + course payments, minus payouts already
            paid or waiting). No commission is deducted in the app. Nobody can
            decide their own payout. Every decision is audit-logged.
          </p>
        </div>

        <div className='grid gap-4 sm:grid-cols-3'>
          <StatCard
            label='Waiting requests'
            value={waiting.length}
            hint={etb(waitingTotal)}
          />
          <StatCard label='Paid out total' value={etb(paidTotal)} />
          <StatCard label='All requests' value={payouts.length} />
        </div>

        {status === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load payouts
            </p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button
              className='mt-2'
              size='sm'
              variant='outline'
              onClick={() => void load()}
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
                  <TableHead>Amount</TableHead>
                  <TableHead>Pay to</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead className='text-end'>Decision</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payouts.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={6}
                      className='py-8 text-center text-muted-foreground'
                    >
                      No payout requests yet. Teachers request from their
                      Earnings page after a payment is approved.
                    </TableCell>
                  </TableRow>
                ) : (
                  payouts.map((payout) => (
                    <TableRow key={payout.id}>
                      <TableCell className='font-medium'>
                        {payout.teacherName}
                      </TableCell>
                      <TableCell>{etb(payout.amountEtb)}</TableCell>
                      <TableCell className='text-sm'>
                        {payout.method === 'cbe' ? 'CBE' : 'Telebirr'} ·{' '}
                        {payout.accountName}
                        <span className='block font-mono text-xs text-muted-foreground'>
                          {payout.accountNumber}
                        </span>
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone={tone[payout.status]}>
                          {payout.status}
                        </StatusBadge>
                        {payout.paidReference && (
                          <span className='block text-xs text-muted-foreground'>
                            ref {payout.paidReference}
                          </span>
                        )}
                        {payout.rejectReason && (
                          <span className='block text-xs text-destructive'>
                            {payout.rejectReason}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {new Date(payout.createdAt).toLocaleDateString('en-GB')}
                      </TableCell>
                      <TableCell>
                        {payout.status === 'requested' ? (
                          <div className='flex flex-col items-end gap-2'>
                            <div className='flex justify-end gap-2'>
                              <Button
                                size='sm'
                                disabled={busyId === payout.id}
                                onClick={() => decide(payout, true)}
                              >
                                Mark paid
                              </Button>
                              <Button
                                size='sm'
                                variant='outline'
                                disabled={busyId === payout.id}
                                onClick={() => decide(payout, false)}
                              >
                                Reject
                              </Button>
                            </div>
                            <Input
                              className='h-8 w-64 text-xs'
                              placeholder='Transfer reference (paid) or reason (reject)'
                              value={inputs[payout.id] ?? ''}
                              onChange={(e) =>
                                setInputs((r) => ({
                                  ...r,
                                  [payout.id]: e.target.value,
                                }))
                              }
                            />
                          </div>
                        ) : (
                          <span className='block text-end text-xs text-muted-foreground'>
                            {payout.decidedAt
                              ? new Date(payout.decidedAt).toLocaleDateString(
                                  'en-GB'
                                )
                              : '—'}
                          </span>
                        )}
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
