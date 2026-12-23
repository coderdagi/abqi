import { useState } from 'react'
import { Download, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { apiPatch, apiPost } from '@/lib/api'
import {
  payouts as seedPayouts,
  type Payout,
  type PayoutStatus,
} from '@/lib/db'
import { demoOnlyAction, mutate } from '@/lib/mutate'
import { useLiveState } from '@/lib/use-live'
import { LiveDataNotice } from '@/components/live-data-notice'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, SectionCard, StatusBadge } from './components'

const unpaid = [
  { teacher: 'Dawit Bekele', lessons: 6, amount: 'ETB 2,475' },
  { teacher: 'Ruth Hailu', lessons: 4, amount: 'ETB 1,980' },
  { teacher: 'Yonas Tesfaye', lessons: 3, amount: 'ETB 1,125' },
  { teacher: 'Tigist Alemu', lessons: 5, amount: 'ETB 1,425' },
]

const statusByPayout: Record<
  PayoutStatus,
  { label: string; tone: 'success' | 'warning' | 'danger' | 'muted' }
> = {
  sent: { label: 'paid', tone: 'success' },
  processing: { label: 'processing', tone: 'warning' },
  pending: { label: 'pending', tone: 'muted' },
  failed: { label: 'failed', tone: 'danger' },
}

function buildHistory(list: Payout[]) {
  return list.map((payout) => {
    const stamp = new Date(payout.createdAt)
    const paid =
      payout.status === 'sent'
        ? stamp.toLocaleDateString('en-GB', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })
        : '—'
    const meta = statusByPayout[payout.status]
    return {
      id: payout.id,
      raw: payout.status,
      reference: payout.id,
      teacher: payout.teacherName,
      amount: `ETB ${payout.amountEtb.toLocaleString('en-US')}`,
      paid,
      status: meta.label,
      tone: meta.tone,
    }
  })
}

export function AdminPayouts() {
  // Bumped after every successful write so useLive refetches the history.
  const [tick, setTick] = useState(0)
  // Live payout rows from the API, honest unavailable state when the API is not configured.
  const { data: payouts, status: liveStatus, retry: retryLive } =
    useLiveState<Payout[]>(`/admin/payouts?r=${tick}`, seedPayouts)
  const history = buildHistory(payouts)

  function createPayout(teacher: string, amountLabel: string) {
    const amountEtb = Number(amountLabel.replace(/\D/g, ''))
    mutate(
      () =>
        apiPost('/admin/payouts', {
          teacherName: teacher,
          amountEtb,
          period: 'Weekly run',
        }),
      () => toast.success(`Payout created for ${teacher} (demo)`)
    )
      .then((result) => {
        if (result) {
          toast.success(`Payout created for ${teacher}`)
          setTick((t) => t + 1)
        }
      })
      .catch(() => toast.error('Could not create the payout'))
  }

  function advance(id: string, status: PayoutStatus) {
    const next: PayoutStatus = status === 'pending' ? 'processing' : 'sent'
    mutate(
      () => apiPatch(`/admin/payouts/${id}`, { status: next }),
      () => toast.success('Payout updated (demo)')
    )
      .then((result) => {
        if (result) {
          toast.success(`Payout marked ${next === 'sent' ? 'paid' : next}`)
          setTick((t) => t + 1)
        }
      })
      .catch(() => toast.error('Could not update the payout'))
  }
  return (
    <>
      <AdminHeader
        title='Payouts'
        subtitle='Unpaid completed lessons and approved rides — weekly payouts.'
        action={
          <Button
            variant='outline'
            onClick={() => demoOnlyAction('Payout list exported')}
          >
            <Download className='me-1 size-4' /> Export list
          </Button>
        }
      />
      <PageMain>
        <LiveDataNotice status={liveStatus} retry={retryLive} />
        <SectionCard
          title='Unpaid completed lessons'
          description='A lesson is paid once — payout_items reference the booking.'
        >
          <div className='space-y-3'>
            {unpaid.map((row) => (
              <div
                key={row.teacher}
                className='flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between'
              >
                <div>
                  <p className='font-medium'>{row.teacher}</p>
                  <p className='text-sm text-muted-foreground'>
                    {row.lessons} completed lessons
                  </p>
                </div>
                <div className='flex items-center gap-3'>
                  <span className='font-semibold'>{row.amount}</span>
                  <Button
                    size='sm'
                    onClick={() => createPayout(row.teacher, row.amount)}
                  >
                    <Plus className='me-1 size-4' /> Create payout
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard title='Payout history'>
          <div className='overflow-x-auto'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Teacher</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className='text-end'>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.map((row) => (
                  <TableRow key={row.reference}>
                    <TableCell className='font-mono text-sm'>
                      {row.reference}
                    </TableCell>
                    <TableCell className='font-medium'>{row.teacher}</TableCell>
                    <TableCell>{row.amount}</TableCell>
                    <TableCell className='text-muted-foreground'>
                      {row.paid}
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={row.tone}>{row.status}</StatusBadge>
                    </TableCell>
                    <TableCell className='text-end'>
                      {row.raw === 'pending' || row.raw === 'processing' ? (
                        <Button
                          size='sm'
                          variant='outline'
                          onClick={() => advance(row.id, row.raw)}
                        >
                          {row.raw === 'pending' ? 'Start' : 'Mark paid'}
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </SectionCard>
      </PageMain>
    </>
  )
}
