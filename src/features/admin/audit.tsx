import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { AdminHeader, PageMain } from './components'

interface AuditRow {
  id: number
  actor_id: string
  action: string
  target_id: string | null
  target_username: string | null
  detail: Record<string, unknown> | null
  created_at: string
}

function detailText(detail: AuditRow['detail']): string {
  if (!detail || Object.keys(detail).length === 0) return '—'
  return Object.entries(detail)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(' · ')
}

export function AdminAudit() {
  const [rows, setRows] = useState<AuditRow[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  function load() {
    setRows(null)
    setError(null)
    supabase
      .from('admin_audit_log')
      .select('id, actor_id, action, target_id, target_username, detail, created_at')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(async ({ data, error: err }) => {
        if (err) {
          setError(err.message)
          setRows([])
          return
        }
        const audit = (data as AuditRow[]) ?? []
        setRows(audit)
        const ids = [
          ...new Set(
            audit.flatMap((r) => [r.actor_id, r.target_id].filter(Boolean) as string[])
          ),
        ]
        if (ids.length > 0) {
          const { data: profiles } = await supabase
            .from('profiles')
            .select('id, full_name, username')
            .in('id', ids)
          const map: Record<string, string> = {}
          for (const row of profiles ?? [])
            map[row.id] = row.full_name || row.username || ''
          setNames(map)
        }
      })
  }

  useEffect(load, [])

  return (
    <>
      <AdminHeader
        title='Audit'
        subtitle='Real entries from admin_audit_log — who did what and when. Read only.'
      />
      <PageMain>
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          Manual account actions and payment approve/reject decisions are
          written here by the server. Entries cannot be edited or deleted
          from the app.
        </div>
        {error && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>Could not load the audit log</p>
            <p className='mt-1 text-muted-foreground'>{error}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}
        {rows === null ? (
          <Skeleton className='h-64 w-full rounded-2xl' />
        ) : (
          <div className='overflow-x-auto rounded-2xl border bg-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Detail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className='py-8 text-center text-muted-foreground'>
                      No audit entries yet. The first manual account or
                      payment decision will appear here.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className='whitespace-nowrap'>
                        {new Date(row.created_at).toLocaleString('en-GB')}
                      </TableCell>
                      <TableCell>{names[row.actor_id] || row.actor_id.slice(0, 8)}</TableCell>
                      <TableCell className='font-medium'>{row.action}</TableCell>
                      <TableCell>
                        {row.target_username ||
                          (row.target_id
                            ? names[row.target_id] || row.target_id.slice(0, 8)
                            : '—')}
                      </TableCell>
                      <TableCell className='max-w-xs truncate text-muted-foreground'>
                        {detailText(row.detail)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </PageMain>
    </>
  )
}
