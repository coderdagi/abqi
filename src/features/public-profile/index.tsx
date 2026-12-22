import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRight, BadgeCheck, Mail, Phone } from 'lucide-react'
import { Logo } from '@/assets/logo'
import { fetchTeacherBySlug, type Profile } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

function initialsOf(name: string) {
  return (
    name
      .split(' ')
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'A'
  )
}

/**
 * Public, unauthenticated teacher profile page — what a scanned profile-share
 * QR code opens. Reads straight from Supabase (RLS: anyone can read a row
 * where role = 'teacher'), no sign-in required to view.
 */
export function PublicTeacherProfile({ slug }: { slug: string }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>(
    'loading'
  )

  useEffect(() => {
    let cancelled = false
    fetchTeacherBySlug(slug).then((p) => {
      if (cancelled) return
      setProfile(p)
      setState(p ? 'ready' : 'missing')
    })
    return () => {
      cancelled = true
    }
  }, [slug])

  return (
    <div className='flex min-h-svh flex-col bg-background'>
      <header className='mx-auto flex w-full max-w-2xl items-center gap-2 px-6 pt-8'>
        <Logo className='size-7 text-brand' />
        <span className='font-display text-lg font-semibold tracking-tight'>
          Abqi
        </span>
      </header>

      <main className='mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-6 py-10'>
        {state === 'loading' && (
          <div className='space-y-4'>
            <Skeleton className='mx-auto size-24 rounded-full' />
            <Skeleton className='mx-auto h-6 w-48' />
            <Skeleton className='mx-auto h-4 w-64' />
          </div>
        )}

        {state === 'missing' && (
          <div className='rounded-3xl border border-border bg-card p-8 text-center shadow-soft'>
            <h1 className='font-display text-xl font-semibold'>
              We couldn't find that teacher
            </h1>
            <p className='mt-2 text-sm text-muted-foreground'>
              This profile link may be out of date. Ask them to share their QR
              code again, or explore teachers on Abqi.
            </p>
            <Button asChild className='mt-6' variant='brand'>
              <Link to='/sign-in'>
                Browse Abqi <ArrowRight className='size-4' />
              </Link>
            </Button>
          </div>
        )}

        {state === 'ready' && profile && (
          <div className='rounded-3xl border border-border bg-card p-8 text-center shadow-soft'>
            <span className='mx-auto grid size-24 place-items-center rounded-full bg-brand/15 text-2xl font-bold text-brand'>
              {initialsOf(profile.name)}
            </span>
            <h1 className='mt-4 flex items-center justify-center gap-1.5 font-display text-2xl font-semibold tracking-tight'>
              {profile.name}
              <BadgeCheck className='size-5 text-brand' aria-hidden />
            </h1>
            <p className='mt-1 text-sm font-medium tracking-wide text-brand uppercase'>
              Teacher on Abqi
            </p>

            <div className='mt-6 flex flex-col items-center gap-2 text-sm text-muted-foreground'>
              <span className='inline-flex items-center gap-2'>
                <Mail className='size-4' /> {profile.email}
              </span>
              {profile.phone && (
                <span className='inline-flex items-center gap-2'>
                  <Phone className='size-4' /> {profile.phone}
                </span>
              )}
            </div>

            <div className='mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center'>
              <Button asChild variant='brand'>
                <Link to='/sign-up'>
                  Book a lesson with {profile.name.split(' ')[0]}
                  <ArrowRight className='size-4' />
                </Link>
              </Button>
              <Button asChild variant='outline'>
                <Link to='/sign-in'>I already have an account</Link>
              </Button>
            </div>
          </div>
        )}

        <p className='mt-8 text-center text-xs text-muted-foreground'>
          Shared via this teacher's Abqi profile QR code.
        </p>
      </main>
    </div>
  )
}
