import { useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { apiPatch } from '@/lib/api'
import { mutate } from '@/lib/mutate'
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
import { AdminHeader, PageMain, StatusBadge } from './components'

type QueueRow = {
  id: string
  learner: string
  amount: string
  txn: string
  proof: string
  age: string
}

// Seed rows shown while the backend is offline (mirror the API queue shape).
const seedQueue: QueueRow[] = [
  {
    id: 'seed-txn-48213',
    learner: 'Hana M.',
    amount: 'ETB 450',
    txn: 'TXN-48213',
    proof: 'receipt-48213.jpg',
    age: '2h',
  },
  {
    id: 'seed-txn-48210',
    learner: 'Yonas G.',
    amount: 'ETB 500',
    txn: 'TXN-48210',
    proof: 'receipt-48210.pdf',
    age: '3h',
  },
  {
    id: 'seed-txn-48205',
    learner: 'Miki A.',
    amount: 'ETB 550',
    txn: 'TXN-48205',
    proof: 'receipt-48205.jpg',
    age: '5h',
  },
  {
    id: 'seed-txn-48201',
    learner: 'Selam T.',
    amount: 'ETB 400',
    txn: 'TXN-48201',
    proof: 'receipt-48201.jpg',
    age: '6h',
  },
  {
    id: 'seed-txn-48198',
    learner: 'Lia K.',
    amount: 'ETB 300',
    txn: 'TXN-48198',
    proof: 'receipt-48198.pdf',
    age: '11h',
  },
]

export function AdminPayments() {
  // Bumped after every decision so useLive refetches the queue.
  const [tick, setTick] = useState(0)
  const queue = useLive<QueueRow[]>(
    `/admin/payments/queue?r=${tick}`,
    seedQueue
  )

  function decide(id: string, txn: string, action: 'verify' | 'reject') {
    const label = action === 'verify' ? 'verified' : 'rejected'
    mutate(
      () => apiPatch(`/payments/${id}`, { action }),
      () => toast.success(`${txn} ${label} (preview)`)
    )
      .then((result) => {
        if (result) {
          toast.success(`${txn} ${label}`)
          setTick((t) => t + 1)
        }
      })
      .catch(() => toast.error(`Could not ${action} this receipt`))
  }
  return (
    <>
      <AdminHeader
        title='Payments'
        subtitle='Receipts waiting for verification — target 12 hours.'
      />
      <PageMain>
        <div className='flex items-start gap-3 rounded-2xl border border-warning/30 bg-tint-butter/40 p-4 text-sm'>
          <ShieldCheck className='mt-0.5 size-4 shrink-0 text-warning' />
          <p>
            Check the real account statement before verifying.{' '}
            <span className='font-medium'>
              A screenshot alone is never proof.
            </span>{' '}
            A transaction number can only be used once.
          </p>
        </div>

        <div className='overflow-x-auto rounded-2xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Learner</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Transaction no.</TableHead>
                <TableHead>Proof</TableHead>
                <TableHead>Age</TableHead>
                <TableHead className='text-end'>Decision</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className='font-medium'>{row.learner}</TableCell>
                  <TableCell>{row.amount}</TableCell>
                  <TableCell className='font-mono text-sm'>{row.txn}</TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.proof}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      tone={
                        row.age.endsWith('h') && parseInt(row.age) >= 8
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {row.age}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    <div className='flex justify-end gap-2'>
                      <Button
                        size='sm'
                        onClick={() => decide(row.id, row.txn, 'verify')}
                      >
                        Verify
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => decide(row.id, row.txn, 'reject')}
                      >
                        Reject
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </PageMain>
    </>
  )
}
