import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { SignupRole } from '@/lib/api-auth'
import { googleLogin, isGoogleEnabled } from '@/lib/google-auth'
import {
  miniAppInitData,
  openExternalFromMiniApp,
} from '@/lib/telegram-miniapp'
import { Button } from '@/components/ui/button'

/** Official multicolour Google "G" mark (inline SVG, no external load). */
export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox='0 0 24 24' className={className} aria-hidden='true'>
      <path
        fill='#4285F4'
        d='M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.3h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.1 3.7-8.8z'
      />
      <path
        fill='#34A853'
        d='M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5L1.3 17.3C3.3 21.3 7.3 24 12 24z'
      />
      <path
        fill='#FBBC05'
        d='M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4L1.3 6.7C.5 8.3 0 10.1 0 12s.5 3.7 1.3 5.3l3.9-2.9z'
      />
      <path
        fill='#EA4335'
        d='M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.7l3.9 2.9c.9-2.9 3.6-4.9 6.8-4.9z'
      />
    </svg>
  )
}

interface GoogleLoginButtonProps {
  /** Roles pre-chosen on the sign-up page (applied to new accounts). */
  roles?: SignupRole[]
  disabled?: boolean
  label?: string
}

/**
 * "Continue with Google". Renders nothing until the owner enables the
 * Google provider in Supabase and sets VITE_GOOGLE_ENABLED=true in
 * Vercel (docs/google-auth.md) — graceful disabled, no dead button.
 *
 * Inside the Telegram Mini App, Google refuses embedded WebViews, so
 * the tap opens abqi.org.et/sign-in?provider=google in the device
 * browser (Telegram openLink), where the same flow finishes.
 */
export function GoogleLoginButton({
  roles,
  disabled,
  label = 'Continue with Google',
}: GoogleLoginButtonProps) {
  const [busy, setBusy] = useState(false)
  if (!isGoogleEnabled()) return null

  async function onClick() {
    if (busy || disabled) return
    setBusy(true)
    try {
      if (miniAppInitData()) {
        const url = new URL('/sign-in', window.location.origin)
        url.searchParams.set('provider', 'google')
        if (roles?.length) url.searchParams.set('roles', roles.join(','))
        if (!openExternalFromMiniApp(url.toString())) {
          window.open(url.toString(), '_blank', 'noopener')
        }
        toast.info(
          'Google sign-in opened in your browser. Finish there, then come back to Telegram.'
        )
        setBusy(false)
        return
      }
      await googleLogin(roles)
      // Full-page redirect to Google — busy stays on.
    } catch (err) {
      setBusy(false)
      toast.error(
        err instanceof Error ? err.message : 'Google sign-in failed'
      )
    }
  }

  return (
    <Button
      type='button'
      variant='outline'
      className='min-h-11 w-full gap-2.5 bg-background font-medium'
      disabled={busy || disabled}
      aria-busy={busy}
      onClick={() => void onClick()}
    >
      {busy ? (
        <Loader2 className='size-5 animate-spin' aria-hidden />
      ) : (
        <GoogleMark className='size-5' />
      )}
      {busy ? 'Opening Google…' : label}
    </Button>
  )
}
