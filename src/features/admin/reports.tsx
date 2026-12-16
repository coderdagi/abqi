import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { AdminHeader, PageMain, StatusBadge } from './components'

const reports = [
  {
    kind: 'safety',
    body: 'In-person lesson without identity verification reported by a parent.',
    reporter: 'Selam T.',
    age: '2 hours ago',
    assigned: 'Unassigned',
    tone: 'danger' as const,
  },
  {
    kind: 'safety',
    body: 'Teacher asked a child to move the lesson to a private chat.',
    reporter: 'Parent of Miki',
    age: 'Today',
    assigned: 'Abki Admin',
    tone: 'danger' as const,
  },
  {
    kind: 'problem',
    body: 'Class link did not open for a confirmed online lesson.',
    reporter: 'Yared S.',
    age: 'Yesterday',
    assigned: 'Abki Admin',
    tone: 'warning' as const,
  },
  {
    kind: 'feedback',
    body: 'Great worksheets — suggest more past-exam practice.',
    reporter: 'Hana M.',
    age: '2 days ago',
    assigned: 'Unassigned',
    tone: 'muted' as const,
  },
]

export function AdminReports() {
  return (
    <>
      <AdminHeader
        title='Reports'
        subtitle='Safety first — assign, note and resolve every report.'
      />
      <PageMain>
        <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
          <span className='font-medium'>Safety reports</span> are handled the
          same day. Children need parent consent and an adult nearby during
          lessons — there is no public chat and no ads.
        </div>

        <div className='space-y-3'>
          {reports.map((report) => (
            <div
              key={report.body}
              className='flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between'
            >
              <div className='min-w-0'>
                <div className='flex flex-wrap items-center gap-2'>
                  <StatusBadge tone={report.tone}>{report.kind}</StatusBadge>
                  <span className='text-xs text-muted-foreground'>
                    {report.age} · reported by {report.reporter}
                  </span>
                </div>
                <p className='mt-2 text-sm'>{report.body}</p>
                <p className='mt-1 text-xs text-muted-foreground'>
                  Assigned to: {report.assigned}
                </p>
              </div>
              <div className='flex shrink-0 gap-2'>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() =>
                    toast.success('Report assigned to you (preview)')
                  }
                >
                  Assign
                </Button>
                <Button
                  size='sm'
                  onClick={() => toast.success('Report resolved (preview)')}
                >
                  Resolve
                </Button>
              </div>
            </div>
          ))}
        </div>
      </PageMain>
    </>
  )
}
