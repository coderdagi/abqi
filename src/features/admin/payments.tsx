import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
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

const queue = [
  {
    learner: 'Hana M.',
    amount: 'ETB 450',
    txn: 'TXN-48213',
    proof: 'receipt-48213.jpg',
    age: '2h',
  },
  {
    learner: 'Yonas G.',
    amount: 'ETB 500',
    txn: 'TXN-48210',
    proof: 'receipt-48210.pdf',
    age: '3h',
  },
  {
    learner: 'Miki A.',
    amount: 'ETB 550',
    txn: 'TXN-48205',
    proof: 'receipt-48205.jpg',
    age: '5h',
  },
  {
    learner: 'Selam T.',
    amount: 'ETB 400',
    txn: 'TXN-48201',
    proof: 'receipt-48201.jpg',
    age: '6h',
  },
  {
    learner: 'Lia K.',
    amount: 'ETB 300',
    txn: 'TXN-48198',
    proof: 'receipt-48198.pdf',
    age: '11h',
  },
]

export function AdminPayments() {
  return (
    <>
      <AdminHeader
        title='Payments'
        subtitle='Receipts waiting for verification — target 12 hours.'
      />
      <PageMain>
        <div className='flex items-start gap-3 rounded-2xl border border-warning/30 bg-[#fff1cf]/40 p-4 text-sm'>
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
                <TableRow key={row.txn}>
                  <TableCell className='font-medium'>{row.learner}</TableCell>
                  <TableCell>{row.amount}</TableCell>
                  <TableCell className='font-mono text-sm'>{row.txn}</TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.proof}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      tone={row.age === '11h' ? 'danger' : 'warning'}
                    >
                      {row.age}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    <div className='flex justify-end gap-2'>
                      <Button
                        size='sm'
                        onClick={() =>
                          toast.success(`${row.txn} verified (preview)`)
                        }
                      >
                        Verify
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() =>
                          toast.success(`${row.txn} rejected (preview)`)
                        }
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
