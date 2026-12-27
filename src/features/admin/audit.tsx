import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain } from './components'

export function AdminAudit() {
  return (
    <>
      <AdminHeader
        title='Audit'
        subtitle='Who did what and when — read only.'
      />
      <PageMain>
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          The audit log will be append-only. Entries cannot be edited or
          deleted — including by owners.
        </div>

        <div className='overflow-x-auto rounded-2xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Actor</TableHead>
                <TableHead>Action</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Access</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell
                  colSpan={5}
                  className='py-8 text-center text-muted-foreground'
                >
                  The audit log is not connected yet — there is no audit table
                  in the database, so no entries are shown. Real entries will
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
