import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, Send } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import {
  isGoogleEnabled,
  linkGoogleIdentity,
  linkedProviders,
} from '@/lib/google-auth'
import { GoogleMark } from '@/components/google-login-button'
import { TelegramLoginButton } from '@/components/telegram-login-button'
import { miniAppInitData } from '@/lib/telegram-miniapp'
import { Button } from '@/components/ui/button'

/**
 * Linked sign-in methods for this one account. Linking Google (or
 * Telegram) here attaches it to the SAME user/profile — roles, bookings
 * and owner status stay exactly as they are, no duplicate account.
 * Same verified email also links automatically at Google sign-in.
 */
export function LinkedAccounts() {
  const [providers, setProviders] = useState<string[] | null>(null)
  const [telegramLinked, setTelegramLinked] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const inMiniApp = Boolean(miniAppInitData())

  async function refresh() {
    const [linked, { data: auth }] = await Promise.all([
      linkedProviders(),
      supabase.auth.getUser(),
    ])
    setProviders(linked)
    if (auth.user) {
      const { data } = await supabase
        .from('profiles')
        .select('telegram_id')
        .eq('id', auth.user.id)
        .maybeSingle()
      setTelegramLinked(Boolean(data?.telegram_id))
    }
  }

  useEffect(() => {
    void refresh()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function onLinkGoogle() {
    setBusy(true)
    try {
      await linkGoogleIdentity()
      // Redirects to Google and back to /sign-in, then here.
    } catch (err) {
      setBusy(false)
      toast.error(
        err instanceof Error ? err.message : 'Could not link Google'
      )
    }
  }

  const googleLinked = providers?.includes('google') ?? false

  return (
    <div className='space-y-4'>
      <div>
        <h3 className='text-base font-medium'>Sign-in methods</h3>
        <p className='text-sm text-muted-foreground'>
          Link Google or Telegram to this same account — one account,
          same roles and bookings, whichever you sign in with.
        </p>
      </div>

      <div className='flex min-h-14 flex-wrap items-center gap-3 rounded-lg border p-3'>
        <GoogleMark className='size-5 shrink-0' />
        <div className='min-w-40 flex-1'>
          <p className='text-sm font-medium'>Google</p>
          <p className='text-xs text-muted-foreground'>
            {providers === null
              ? 'Checking…'
              : googleLinked
                ? 'Linked — you can sign in with Google.'
                : isGoogleEnabled()
                  ? 'Not linked yet.'
                  : 'Google sign-in is not switched on yet.'}
          </p>
        </div>
        {googleLinked ? (
          <span className='inline-flex items-center gap-1 text-sm font-medium text-emerald-600'>
            <CheckCircle2 className='size-4' aria-hidden /> Linked
          </span>
        ) : isGoogleEnabled() && !inMiniApp ? (
          <Button
            type='button'
            variant='outline'
            className='min-h-11'
            disabled={busy}
            aria-busy={busy}
            onClick={() => void onLinkGoogle()}
          >
            {busy ? (
              <Loader2 className='size-4 animate-spin' aria-hidden />
            ) : null}
            Link Google
          </Button>
        ) : isGoogleEnabled() && inMiniApp ? (
          <p className='text-xs text-muted-foreground'>
            Open abqi.org.et in your browser to link Google.
          </p>
        ) : null}
      </div>

      <div className='flex min-h-14 flex-wrap items-center gap-3 rounded-lg border p-3'>
        <Send className='size-5 shrink-0 text-sky-500' aria-hidden />
        <div className='min-w-40 flex-1'>
          <p className='text-sm font-medium'>Telegram</p>
          <p className='text-xs text-muted-foreground'>
            {telegramLinked === null
              ? 'Checking…'
              : telegramLinked
                ? 'Linked — you can sign in with Telegram.'
                : 'Not linked yet.'}
          </p>
        </div>
        {telegramLinked ? (
          <span className='inline-flex items-center gap-1 text-sm font-medium text-emerald-600'>
            <CheckCircle2 className='size-4' aria-hidden /> Linked
          </span>
        ) : !inMiniApp ? (
          <div className='min-w-52 flex-1 sm:flex-none'>
            <TelegramLoginButton
              link
              onSuccess={() => {
                toast.success(
                  'Telegram is now linked to your Abqi account.'
                )
                void refresh()
              }}
              onError={(message) => toast.error(message)}
            />
          </div>
        ) : (
          <p className='text-xs text-muted-foreground'>
            Sign in here in Telegram once and it links automatically.
          </p>
        )}
      </div>
    </div>
  )
}
