import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  fetchSafetyReports,
  updateSafetyReportStatus,
  type SafetyReport,
  type SafetyReportStatus,
} from '@/lib/trust'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { AdminHeader, PageMain, StatusBadge } from './components'

type InboxState =
  | { kind: 'loading' }
  | { kind: 'unavailable' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rows: SafetyReport[] }

const kindTone = {
  safety: 'danger',
  problem: 'warning',
  feedback: 'muted',
} as const

const statusTone = {
  new: 'danger',
  triaging: 'warning',
  resolved: 'success',
  dismissed: 'muted',
} as const

/**
 * Real safety-report inbox backed by `safety_reports` (Phase 2
 * migration). Until that migration is applied, reports arrive by email
 * at help@abqi.et and this page says so — it never shows sample reports.
 */
export function AdminReports() {
  const { t } = useI18n()
  const [state, setState] = useState<InboxState>({ kind: 'loading' })
  const [busyId, setBusyId] = useState<string | null>(null)

  function applyResult(
    result: Awaited<ReturnType<typeof fetchSafetyReports>>
  ) {
    if (result.ok) setState({ kind: 'ready', rows: result.data })
    else if (result.unavailable) setState({ kind: 'unavailable' })
    else setState({ kind: 'error', message: result.error })
  }

  function load() {
    setState({ kind: 'loading' })
    fetchSafetyReports().then(applyResult)
  }

  useEffect(() => {
    let cancelled = false
    fetchSafetyReports().then((result) => {
      if (!cancelled) applyResult(result)
    })
    return () => {
      cancelled = true
    }
    // applyResult only sets state from the fetch result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function triage(report: SafetyReport, status: SafetyReportStatus) {
    setBusyId(report.id)
    const result = await updateSafetyReportStatus(report.id, status)
    setBusyId(null)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(`Report marked ${status}.`)
    load()
  }

  return (
    <>
      <AdminHeader
        title={t('phase4.admin_safety_title')}
        subtitle='Safety first — triage and resolve every report.'
      />
      <PageMain>
        <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
          <span className='font-medium'>Safety reports</span> must be triaged
          promptly — do not promise families a response time the team cannot
          staff. Children need parent consent and an adult nearby during
          lessons.
        </div>

        {state.kind === 'loading' && (
          <Skeleton className='h-48 w-full rounded-2xl' />
        )}

        {state.kind === 'unavailable' && (
          <div className='rounded-2xl border border-warning/30 bg-tint-butter/40 p-4 text-sm'>
            <p className='font-medium'>Report inbox not available yet</p>
            <p className='mt-1 text-muted-foreground'>
              The Phase 2 trust-loop migration has not been applied to this
              Supabase project. Until it is, safety reports arrive by email
              at <span className='font-medium'>help@abqi.et</span> — that
              inbox must be monitored daily. Apply{' '}
              <code>20261223120100_trust_loop_tables_storage.sql</code> (see{' '}
              <code>supabase/README.md</code>) to enable this queue.
            </p>
          </div>
        )}

        {state.kind === 'error' && (
          <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
            <p className='font-medium text-destructive'>
              Could not load reports
            </p>
            <p className='mt-1 text-muted-foreground'>{state.message}</p>
            <Button className='mt-2' size='sm' variant='outline' onClick={load}>
              Try again
            </Button>
          </div>
        )}

        {state.kind === 'ready' && state.rows.length === 0 && (
          <div className='rounded-2xl border bg-card p-8 text-center text-sm text-muted-foreground'>
            No reports yet.
          </div>
        )}

        {state.kind === 'ready' && (
          <div className='space-y-3'>
            {state.rows.map((report) => (
              <div
                key={report.id}
                className='flex flex-col gap-3 rounded-2xl border bg-card p-4 sm:flex-row sm:items-center sm:justify-between'
              >
                <div className='min-w-0'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <StatusBadge tone={kindTone[report.kind]}>
                      {report.kind}
                    </StatusBadge>
                    <StatusBadge tone={statusTone[report.status]}>
                      {report.status}
                    </StatusBadge>
                    <span className='text-xs text-muted-foreground'>
                      {new Date(report.createdAt).toLocaleString('en-GB')} ·
                      reporter {report.reporterId.slice(0, 8)}…
                      {report.reportedUserId
                        ? ` · reported ${report.reportedUserId.slice(0, 8)}…`
                        : ''}
                      {report.bookingId
                        ? ` · booking ${report.bookingId.slice(0, 8)}…`
                        : ''}
                    </span>
                  </div>
                  <p className='mt-2 text-sm whitespace-pre-wrap'>
                    {report.message}
                  </p>
                </div>
                <div className='flex shrink-0 flex-wrap gap-2'>
                  {report.status === 'new' && (
                    <Button
                      size='sm'
                      variant='outline'
                      disabled={busyId === report.id}
                      onClick={() => triage(report, 'triaging')}
                    >
                      Start triage
                    </Button>
                  )}
                  {(report.status === 'new' ||
                    report.status === 'triaging') && (
                    <>
                      <Button
                        size='sm'
                        disabled={busyId === report.id}
                        onClick={() => triage(report, 'resolved')}
                      >
                        Resolve
                      </Button>
                      <Button
                        size='sm'
                        variant='outline'
                        disabled={busyId === report.id}
                        onClick={() => triage(report, 'dismissed')}
                      >
                        Dismiss
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </PageMain>
    </>
  )
}
