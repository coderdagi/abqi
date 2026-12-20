import { CheckCircle2, Clock3, Info } from 'lucide-react'
import { toast } from 'sonner'
import { payments as seedPayments, type Payment } from '@/lib/db'
import { useLive } from '@/lib/use-live'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PageHero } from '@/components/dashboard/page-hero'

const stats = [
  {
    label: 'Paid this month',
    value: 'ETB 1,650',
    note: '3 bookings',
    icon: CheckCircle2,
    iconClass: 'text-success bg-tint-mint',
  },
  {
    label: 'Awaiting check',
    value: 'ETB 600',
    note: '1 receipt in review',
    icon: Clock3,
    iconClass: 'text-warning bg-tint-butter',
  },
]

function paymentHelp() {
  toast.success('Opening payment help (preview)')
}

export function PaymentsPage() {
  // Live payment history from the API, seed rows when offline.
  const payments = useLive<Payment[]>('/payments', seedPayments)
  return (
    <>
      <PageHero art='family'>
        <div>
          <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
            Family
          </p>
          <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
            Payments
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            History, status and refunds for your bookings.
          </p>
        </div>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {stats.map((stat) => (
            <Card key={stat.label}>
              <CardContent className='flex items-center gap-4 p-5'>
                <span
                  className={`grid size-11 shrink-0 place-items-center rounded-2xl ${stat.iconClass}`}
                >
                  <stat.icon className='size-5' />
                </span>
                <div className='min-w-0'>
                  <p className='text-sm text-muted-foreground'>{stat.label}</p>
                  <p className='mt-1 text-2xl font-semibold'>
                    {stat.value}{' '}
                    <span className='text-sm font-normal text-muted-foreground'>
                      {stat.note}
                    </span>
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Payment history</CardTitle>
          </CardHeader>
          <CardContent>
            <div className='overflow-x-auto'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Subject</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reference</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className='font-medium'>
                        {payment.subject}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {payment.date}
                      </TableCell>
                      <TableCell className='whitespace-nowrap'>
                        {payment.amount}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`text-sm font-medium ${payment.statusClass}`}
                        >
                          {payment.status}
                        </span>
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {payment.reference}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className='flex flex-wrap gap-2'>
          <Button variant='outline' onClick={paymentHelp}>
            <Info className='me-1 size-4' /> Payment help
          </Button>
        </div>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>
    </>
  )
}
