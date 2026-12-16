import { Download, Plus } from 'lucide-react'
import { toast } from 'sonner'
import {
  payouts as seedPayouts,
  type Payout,
  type PayoutStatus,
} from '@/lib/db'
import { useLive } from '@/lib/use-live'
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
  // Live payout rows from the API, seed history when offline.
  const payouts = useLive<Payout[]>('/admin/payouts', seedPayouts)
  const history = buildHistory(payouts)
  return (
    <>
      <AdminHeader
        title='Payouts'
        subtitle='Unpaid completed lessons and approved rides — weekly payouts.'
        action={
          <Button
            variant='outline'
            onClick={() => toast.success('Payout list exported (preview)')}
          >
            <Download className='me-1 size-4' /> Export list
          </Button>
        }
      />
      <PageMain>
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
                    onClick={() =>
                      toast.success(
                        `Payout created for ${row.teacher} (preview)`
                      )
                    }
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
