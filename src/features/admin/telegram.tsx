import { useEffect, useState } from 'react'
import { toast } from 'sonner'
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

interface TelegramStatus {
  tokenConfigured: boolean
  bot: { valid: boolean; username?: string } | null
  webhook: { url: string; pending: number; lastError: string | null } | null
  counts: Record<string, number>
  telegramUsers: number
  recent: Array<{
    event_type: string
    status: string
    attempts: number
    last_error: string | null
    created_at: string
    sent_at: string | null
  }>
}

async function callNotify<T>(action: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(
    'telegram-notify',
    { body: { action } }
  )
  if (error) throw error
  return data as T
}

/**
 * Admin Telegram bot page: is the token configured (never shown), is it
 * valid, queue/log, test DM to yourself, and one-tap bot setup (webhook,
 * Open Abqi menu button, commands). Owner adds the token in Supabase
 * Edge Functions secrets — never in chat.
 */
export function AdminTelegram() {
  const [status, setStatus] = useState<TelegramStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  function load() {
    setError(null)
    callNotify<TelegramStatus>('status')
      .then(setStatus)
      .catch((e) => {
        setError(
          e instanceof Error
            ? e.message
            : 'Could not load Telegram status. Is the telegram-notify function deployed?'
        )
        setStatus(null)
      })
  }

  useEffect(load, [])

  async function run(action: string, label: string) {
    setBusy(action)
    try {
      const res = await callNotify<{ ok?: boolean; message?: string; sent?: number }>(
        action
      )
      toast[res.ok === false ? 'error' : 'success'](
        res.message ??
          (action === 'process'
            ? `Queue processed: ${res.sent ?? 0} sent.`
            : `${label} done.`)
      )
      load()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : `${label} failed`)
    }
    setBusy(null)
  }

  return (
    <PageMain>
      <AdminHeader
        title='Telegram bot'
        subtitle='Bot notifications, Mini App menu button and commands for @Abqibot.'
      />
      {error && (
        <p className='rounded-lg border border-destructive/40 p-4 text-sm'>
          {error}
        </p>
      )}
      {!status && !error && <Skeleton className='h-40 w-full' />}
      {status && (
        <div className='grid gap-6'>
          <section className='rounded-lg border p-4'>
            <h2 className='font-semibold'>Status</h2>
            <ul className='mt-2 grid gap-1 text-sm'>
              <li>
                Bot token secret:{' '}
                <strong>
                  {status.tokenConfigured ? 'configured' : 'NOT configured'}
                </strong>
                {status.tokenConfigured &&
                  (status.bot?.valid
                    ? ` — valid (@${status.bot.username ?? 'Abqibot'})`
                    : ' — INVALID or revoked (Telegram refused it)')}
              </li>
              <li>
                Users with Telegram linked: {status.telegramUsers}
              </li>
              <li>
                Webhook: {status.webhook?.url || 'not set'}
                {status.webhook?.lastError
                  ? ` (last error: ${status.webhook.lastError})`
                  : ''}
              </li>
              <li>
                Queue:{' '}
                {Object.entries(status.counts)
                  .map(([k, v]) => `${k} ${v}`)
                  .join(' · ')}
              </li>
            </ul>
            {!status.tokenConfigured && (
              <div className='mt-3 rounded-md bg-muted p-3 text-sm'>
                <p className='font-medium'>Owner setup (2 minutes, token never in chat):</p>
                <ol className='mt-1 list-decimal ps-5'>
                  <li>
                    Telegram → @BotFather → /mybots → @Abqibot → API Token →
                    Revoke current token (creates a fresh one). Copy it.
                  </li>
                  <li>
                    Supabase dashboard → project abqi-production → Edge
                    Functions → Secrets → add{' '}
                    <code>TELEGRAM_BOT_TOKEN</code> with that value. Save.
                  </li>
                  <li>
                    Come back here → Set up bot → Send test to me. Also open
                    @Abqibot and tap Start so the bot can message you.
                  </li>
                </ol>
                <p className='mt-1'>
                  Until then in-app notifications work and Telegram messages
                  wait in the queue — nothing is lost or faked.
                </p>
              </div>
            )}
            <div className='mt-4 flex flex-wrap gap-2'>
              <Button
                className='min-h-11'
                disabled={busy !== null}
                onClick={() => void run('setup_bot', 'Bot setup')}
              >
                {busy === 'setup_bot' ? 'Setting up…' : 'Set up bot (menu + commands)'}
              </Button>
              <Button
                variant='outline'
                className='min-h-11'
                disabled={busy !== null}
                onClick={() => void run('test', 'Test')}
              >
                {busy === 'test' ? 'Sending…' : 'Send test to me'}
              </Button>
              <Button
                variant='outline'
                className='min-h-11'
                disabled={busy !== null}
                onClick={() => void run('process', 'Process queue')}
              >
                {busy === 'process' ? 'Processing…' : 'Process queue now'}
              </Button>
              <Button
                variant='ghost'
                className='min-h-11'
                disabled={busy !== null}
                onClick={load}
              >
                Refresh
              </Button>
            </div>
          </section>

          <section className='rounded-lg border p-4'>
            <h2 className='font-semibold'>Recent notifications</h2>
            {status.recent.length === 0 ? (
              <p className='mt-2 text-sm text-muted-foreground'>
                Nothing queued yet. Booking, payment, lesson, attendance, ad
                and review events will appear here.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Tries</TableHead>
                    <TableHead>Note</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {status.recent.map((r, i) => (
                    <TableRow key={i}>
                      <TableCell>{r.event_type}</TableCell>
                      <TableCell>{r.status}</TableCell>
                      <TableCell>{r.attempts}</TableCell>
                      <TableCell>{r.last_error ?? '—'}</TableCell>
                      <TableCell>
                        {new Date(r.created_at).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        </div>
      )}
    </PageMain>
  )
}
