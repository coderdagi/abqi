import { auditLog as seedAudit, type AuditEntry } from '@/lib/db'
import { useLiveState } from '@/lib/use-live'
import { LiveDataNotice } from '@/components/live-data-notice'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain, StatusBadge } from './components'

const actorNames: Record<string, string> = {
  'admin@abqi.com': 'Abqi Admin',
  'owner@abqi.com': 'Owner',
}

function buildEntries(list: AuditEntry[]) {
  return list.map((entry) => {
    const stamp = new Date(entry.at)
    const time = `${stamp.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })} · ${stamp.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })}`
    return {
      id: entry.id,
      time,
      actor: actorNames[entry.actor] ?? entry.actor,
      action: entry.action,
      target: entry.target,
    }
  })
}

export function AdminAudit() {
  // Live audit rows from the API, honest unavailable state when the API is not configured.
  const { data: auditLog, status: liveStatus, retry: retryLive } =
    useLiveState<AuditEntry[]>('/admin/audit', seedAudit)
  const entries = buildEntries(auditLog)
  return (
    <>
      <AdminHeader
        title='Audit'
        subtitle='Who did what and when — read only.'
      />
      <PageMain>
        <LiveDataNotice status={liveStatus} retry={retryLive} />
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          The audit log is append-only. Entries cannot be edited or deleted —
          including by owners.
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
              {entries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className='whitespace-nowrap text-muted-foreground'>
                    {entry.time}
                  </TableCell>
                  <TableCell className='font-medium'>{entry.actor}</TableCell>
                  <TableCell className='font-mono text-sm'>
                    {entry.action}
                  </TableCell>
                  <TableCell className='text-muted-foreground'>
                    {entry.target}
                  </TableCell>
                  <TableCell>
                    <StatusBadge tone='muted'>read only</StatusBadge>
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
