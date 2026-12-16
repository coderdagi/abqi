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

type TeacherRow = {
  name: string
  subjects: string
  exam: string
  documents: string
  status: 'submitted' | 'approved' | 'rejected' | 'suspended'
}

const rows: TeacherRow[] = [
  {
    name: 'Abel Tesfaye',
    subjects: 'Mathematics, Physics',
    exam: '84% · passed',
    documents: 'ID + credential',
    status: 'submitted',
  },
  {
    name: 'Ruth Kebede',
    subjects: 'English',
    exam: 'Exam 18 Dec',
    documents: 'ID uploaded',
    status: 'submitted',
  },
  {
    name: 'Dawit Bekele',
    subjects: 'Mathematics, Physics',
    exam: '91% · passed',
    documents: 'Verified',
    status: 'approved',
  },
  {
    name: 'Kebede Solomon',
    subjects: 'Music',
    exam: '62% · below pass mark',
    documents: 'ID uploaded',
    status: 'rejected',
  },
  {
    name: 'Meron Alemu',
    subjects: 'Biology',
    exam: '78% · passed',
    documents: 'Verified',
    status: 'suspended',
  },
]

const statusTone = {
  submitted: 'warning',
  approved: 'success',
  rejected: 'danger',
  suspended: 'muted',
} as const

export function AdminTeachers() {
  return (
    <>
      <AdminHeader
        title='Teachers'
        subtitle='Queue by status — review documents, exam result and subjects.'
      />
      <PageMain>
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          Approval checks: ID and credentials, subject exam (pass mark 70%,
          retry after 30 days) and subject list. Rejections must include a
          reason.
        </div>

        <div className='overflow-x-auto rounded-2xl border bg-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Teacher</TableHead>
                <TableHead>Subjects</TableHead>
                <TableHead>Exam</TableHead>
                <TableHead>Documents</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className='text-end'>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.name}>
                  <TableCell className='font-medium'>{row.name}</TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.subjects}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.exam}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {row.documents}
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone={statusTone[row.status]}>
                      {row.status}
                    </StatusBadge>
                  </TableCell>
                  <TableCell>
                    <div className='flex justify-end gap-2'>
                      <Button
                        size='sm'
                        onClick={() =>
                          toast.success(`${row.name} approved (preview)`)
                        }
                        disabled={row.status !== 'submitted'}
                      >
                        Approve
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() =>
                          toast.success(`${row.name} rejected (preview)`)
                        }
                        disabled={row.status !== 'submitted'}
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
