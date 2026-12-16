import { toast } from 'sonner'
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
import { AdminHeader, PageMain, StatusBadge } from './components'

const bookings = [
  {
    id: 'B-1041',
    learner: 'Hana M.',
    teacher: 'Selamawit G.',
    subject: 'English',
    when: '20 Dec · 5:00 PM',
    price: 'ETB 400',
    status: 'requested',
    tone: 'muted' as const,
  },
  {
    id: 'B-1039',
    learner: 'Jonas K.',
    teacher: 'Yonas Tesfaye',
    subject: 'Guitar',
    when: '19 Dec · 6:00 PM',
    price: 'ETB 500',
    status: 'awaiting payment',
    tone: 'warning' as const,
  },
  {
    id: 'B-1036',
    learner: 'Miki A.',
    teacher: 'Dawit Bekele',
    subject: 'Mathematics',
    when: '15 Dec · 4:00 PM',
    price: 'ETB 450',
    status: 'checking',
    tone: 'warning' as const,
  },
  {
    id: 'B-1024',
    learner: 'Hana M.',
    teacher: 'Dawit Bekele',
    subject: 'Mathematics',
    when: 'Today · 4:00 PM',
    price: 'ETB 450',
    status: 'confirmed',
    tone: 'success' as const,
  },
  {
    id: 'B-1019',
    learner: 'Yared S.',
    teacher: 'Samuel Desalegn',
    subject: 'Physics',
    when: '8 Dec · 7:00 PM',
    price: 'ETB 480',
    status: 'disputed',
    tone: 'danger' as const,
  },
  {
    id: 'B-1015',
    learner: 'Lia K.',
    teacher: 'Tigist Alemu',
    subject: 'English',
    when: '2 Dec · 3:00 PM',
    price: 'ETB 300',
    status: 'refunded',
    tone: 'success' as const,
  },
]

export function AdminBookings() {
  return (
    <>
      <AdminHeader
        title='Bookings'
        subtitle='All bookings with filters — resolve disputes and record the decision.'
      />
      <PageMain>
        <div className='flex flex-col gap-2 sm:flex-row'>
          <Input
            placeholder='Search booking, learner or teacher…'
            className='sm:max-w-xs'
            aria-label='Search bookings'
          />
          <select
            className='h-9 rounded-md border border-input bg-background px-3 text-sm dark:bg-background'
            aria-label='Filter by status'
            defaultValue='all'
          >
            <option value='all'>All statuses</option>
            <option value='requested'>Requested</option>
            <option value='awaiting payment'>Awaiting payment</option>
            <option value='checking'>Checking</option>
            <option value='confirmed'>Confirmed</option>
            <option value='disputed'>Disputed</option>
            <option value='refunded'>Refunded</option>
          </select>
        </div>

        <div className='overflow-x-auto rounded-2xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Booking</TableHead>
                <TableHead>Learner</TableHead>
                <TableHead>Teacher</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead>When</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className='text-end'>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bookings.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className='font-mono text-sm'>{row.id}</TableCell>
                  <TableCell className='font-medium'>{row.learner}</TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.teacher}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.subject}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.when}
                  </TableCell>
                  <TableCell>{row.price}</TableCell>
                  <TableCell>
                    <StatusBadge tone={row.tone}>{row.status}</StatusBadge>
                  </TableCell>
                  <TableCell>
                    <div className='flex justify-end'>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() =>
                          toast.success(
                            row.status === 'disputed'
                              ? `Dispute on ${row.id} opened (preview)`
                              : `Booking ${row.id} opened (preview)`
                          )
                        }
                      >
                        {row.status === 'disputed' ? 'Resolve' : 'Open'}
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
