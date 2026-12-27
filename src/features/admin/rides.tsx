import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, StatCard } from './components'

export function AdminRides() {
  return (
    <>
      <AdminHeader
        title='Rides'
        subtitle='Travel support for in-person lessons over 5 km.'
      />
      <PageMain>
        <div className='grid gap-4 sm:grid-cols-3'>
          <StatCard
            label='Budget used'
            value='—'
            hint='Not connected yet — no rides table'
          />
          <StatCard
            label='Pending claims'
            value='—'
            hint='Not connected yet — no rides table'
          />
          <StatCard
            label='Ride limit'
            value='ETB 300'
            hint='Lower of 300 ETB and Abqi share · owner may approve more'
          />
        </div>

        <div className='overflow-x-auto rounded-2xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Booking</TableHead>
                <TableHead>Teacher</TableHead>
                <TableHead>Distance</TableHead>
                <TableHead>Fare</TableHead>
                <TableHead>Limit</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell
                  colSpan={6}
                  className='py-8 text-center text-muted-foreground'
                >
                  Ride claims are not connected yet — there is no rides table
                  in the database, so no claims are shown. Real claims will
                  appear here once that table exists.
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </PageMain>
    </>
  )
}
