import { useCallback, useEffect, useState } from 'react'
import { Coins, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { useI18n } from '@/lib/i18n'
import {
  cancelPayout,
  fetchEarnings,
  fetchPayouts,
  requestPayout,
  type Earnings,
  type Payout,
} from '@/lib/payouts'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/empty-state'
import { HelpContact } from '@/components/help-contact'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

const selectClass =
  'min-h-11 w-full rounded-md border bg-background px-3 text-sm'

function etb(value: number) {
  return `ETB ${value.toLocaleString()}`
}

export function EarningsPage() {
  const { t } = useI18n()
  const [earnings, setEarnings] = useState<Earnings | null>(null)
  const [payouts, setPayouts] = useState<Payout[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<'telebirr' | 'cbe'>('telebirr')
  const [accountName, setAccountName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [earn, rows] = await Promise.all([fetchEarnings(), fetchPayouts()])
    setEarnings(earn.earnings)
    setPayouts(rows.payouts)
    setError(earn.error ?? rows.error)
    setStatus(earn.error || rows.error ? 'error' : 'ready')
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load on mount, same pattern as other data pages
    void load()
  }, [load])

  async function send() {
    const value = Math.floor(Number(amount))
    if (!value || value < 1) {
      toast.error(t('earn.amount'))
      return
    }
    if (earnings && value > earnings.availableEtb) {
      toast.error(`${t('earn.available')}: ${etb(earnings.availableEtb)}`)
      return
    }
    if (!accountName.trim() || accountNumber.trim().length < 4) {
      toast.error(t('earn.account_number'))
      return
    }
    setBusy(true)
    const { error: requestError } = await requestPayout({
      amountEtb: value,
      method,
      accountName,
      accountNumber,
    })
    setBusy(false)
    if (requestError) {
      toast.error(requestError)
      return
    }
    toast.success(t('earn.st_requested'))
    setAmount('')
    void load()
  }

  const stats: [string, number][] = earnings
    ? [
        [t('earn.available'), earnings.availableEtb],
        [t('earn.total'), earnings.totalEarnedEtb],
        [t('earn.bookings'), earnings.approvedBookingsEtb],
        [t('earn.courses'), earnings.approvedCoursesEtb],
        [t('earn.paid_out'), earnings.paidOutEtb],
        [t('earn.pending'), earnings.pendingRequestsEtb],
      ]
    : []

  return (
    <>
      <Header />
      <Main className='space-y-6 pb-28 sm:pb-8'>
        <header className='space-y-1'>
          <h1 className='flex items-center gap-2 text-2xl font-semibold'>
            <Coins className='size-6' /> {t('nav.earnings')}
          </h1>
          <p className='max-w-2xl text-sm text-muted-foreground'>
            {t('earn.subtitle')}
          </p>
        </header>

        {status === 'loading' ? (
          <Skeleton className='h-48 w-full rounded-2xl' />
        ) : status === 'error' ? (
          <EmptyState
            tone='error'
            title={t('nav.earnings')}
            description={error ?? ''}
            action={{ label: 'Try again', onClick: () => void load() }}
          />
        ) : (
          <>
            <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
              {stats.map(([label, value], index) => (
                <div
                  key={label}
                  className={
                    index === 0
                      ? 'rounded-xl border border-primary/40 bg-card p-4'
                      : 'rounded-xl border bg-card p-4'
                  }
                >
                  <p className='text-sm text-muted-foreground'>{label}</p>
                  <p className='mt-1 text-2xl font-semibold'>{etb(value)}</p>
                </div>
              ))}
            </div>

            <section className='space-y-3 rounded-xl border bg-card p-4'>
              <h2 className='flex items-center gap-2 text-lg font-semibold'>
                <Wallet className='size-5' /> {t('earn.request')}
              </h2>
              <p className='text-sm text-muted-foreground'>{t('earn.note')}</p>
              <div className='grid gap-3 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label htmlFor='payout-amount'>{t('earn.amount')}</Label>
                  <Input
                    id='payout-amount'
                    type='number'
                    min={1}
                    max={earnings?.availableEtb}
                    className='min-h-11'
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={String(earnings?.availableEtb ?? 0)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='payout-method'>{t('earn.method')}</Label>
                  <select
                    id='payout-method'
                    className={selectClass}
                    value={method}
                    onChange={(e) =>
                      setMethod(e.target.value as 'telebirr' | 'cbe')
                    }
                  >
                    <option value='telebirr'>Telebirr</option>
                    <option value='cbe'>CBE</option>
                  </select>
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='payout-name'>{t('earn.account_name')}</Label>
                  <Input
                    id='payout-name'
                    className='min-h-11'
                    value={accountName}
                    onChange={(e) => setAccountName(e.target.value)}
                    autoComplete='name'
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='payout-number'>
                    {t('earn.account_number')}
                  </Label>
                  <Input
                    id='payout-number'
                    className='min-h-11'
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    autoComplete='off'
                    inputMode='numeric'
                  />
                </div>
              </div>
              <Button
                className='min-h-11 w-full sm:w-auto'
                disabled={busy || !earnings || earnings.availableEtb < 1}
                onClick={send}
              >
                {t('earn.send_request')}
              </Button>
            </section>

            <section className='space-y-3'>
              <h2 className='text-lg font-semibold'>{t('earn.history')}</h2>
              {payouts.length === 0 ? (
                <p className='text-sm text-muted-foreground'>
                  {t('earn.empty')}
                </p>
              ) : (
                payouts.map((payout) => (
                  <div
                    key={payout.id}
                    className='space-y-1 rounded-xl border bg-card p-4 text-sm'
                  >
                    <div className='flex flex-wrap items-start justify-between gap-2'>
                      <p className='font-semibold'>{etb(payout.amountEtb)}</p>
                      <Badge
                        variant={
                          payout.status === 'paid' ? 'default' : 'secondary'
                        }
                      >
                        {t(`earn.st_${payout.status}`)}
                      </Badge>
                    </div>
                    <p className='text-muted-foreground'>
                      {payout.method === 'cbe' ? 'CBE' : 'Telebirr'} ·{' '}
                      {payout.accountName} · {payout.accountNumber} ·{' '}
                      {new Date(payout.createdAt).toLocaleDateString('en-GB')}
                    </p>
                    {payout.paidReference && (
                      <p className='text-muted-foreground'>
                        Ref: {payout.paidReference}
                      </p>
                    )}
                    {payout.rejectReason && (
                      <p className='text-destructive'>{payout.rejectReason}</p>
                    )}
                    {payout.status === 'requested' && (
                      <Button
                        variant='ghost'
                        className='min-h-11 text-destructive'
                        onClick={async () => {
                          const { error: cancelError } = await cancelPayout(
                            payout.id
                          )
                          if (cancelError) toast.error(cancelError)
                          else void load()
                        }}
                      >
                        {t('earn.cancel')}
                      </Button>
                    )}
                  </div>
                ))
              )}
            </section>
            <HelpContact className='justify-start' />
          </>
        )}
      </Main>
    </>
  )
}
