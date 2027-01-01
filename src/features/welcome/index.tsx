import { useEffect, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { fetchMe, patchMe, type Me } from '@/lib/me'
import type { SignupRole } from '@/lib/api-auth'
import { completeRoleChoice } from '@/lib/google-auth'
import { RoleChoice } from '@/components/role-choice'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { LearnerStep, ParentStep, TeacherStep } from './role-steps'

type Stage = 'loading' | 'choose-role' | 'splash' | 'role' | 'success'
type Role = 'learner' | 'parent' | 'teacher'

const ROLE_COPY: Record<
  Role,
  { label: string; blurb: string; image: string; successCopy: string }
> = {
  learner: {
    label: 'Learner',
    blurb:
      'Find the right tutor, book lessons, and keep track of every subject you are learning.',
    image: '/images/brand/welcome-learner.webp',
    successCopy:
      'Browse teachers — check each profile’s verification status — and book your first lesson whenever you are ready.',
  },
  parent: {
    label: 'Parent',
    blurb:
      "Manage your children's accounts, approve bookings, and keep every class link in one place.",
    image: '/images/brand/welcome-parent.webp',
    successCopy:
      'Browse teachers — check each profile’s verification status — and book your first lesson for your family.',
  },
  teacher: {
    label: 'Teacher',
    blurb:
      'Build your public profile, set your price and availability, and start getting booked.',
    image: '/images/brand/welcome-teacher.webp',
    successCopy:
      'Your profile is live in the directory with verification pending until Abqi checks are complete — refine any detail any time from Settings.',
  },
}

function isKnownRole(role: string): role is Role {
  return role === 'learner' || role === 'parent' || role === 'teacher'
}

function StepDot({ active, done }: { active: boolean; done?: boolean }) {
  return (
    <span
      className={cn(
        'size-2.5 rounded-full transition-colors',
        done ? 'bg-primary' : active ? 'bg-primary' : 'bg-muted-foreground/30'
      )}
    />
  )
}

export function WelcomePage() {
  const navigate = useNavigate()
  const auth = useAuthStore((s) => s.auth)
  const [stage, setStage] = useState<Stage>('loading')
  const [me, setMe] = useState<Me | null>(null)
  const [chosenRoles, setChosenRoles] = useState<SignupRole[]>([])
  const [savingRoles, setSavingRoles] = useState(false)
  const [roleError, setRoleError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchMe()
      .then((result) => {
        if (cancelled) return
        setMe(result)
        // Brand-new Google account: role choice comes first and cannot
        // be skipped (no silent learner default).
        setStage(result.roleChoicePending ? 'choose-role' : 'splash')
      })
      .catch(() => {
        if (!cancelled) setStage('splash')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const rawRole = me?.role || auth.user?.role?.[0] || 'learner'
  const role: Role = isKnownRole(rawRole) ? rawRole : 'learner'
  const name = (me?.name || auth.user?.name || 'there').split(' ')[0]
  const copy = ROLE_COPY[role]

  async function markComplete() {
    try {
      await patchMe({ onboarding_completed: true })
    } catch {
      // Best-effort — the local flag below still lets the user through, and
      // the write will naturally succeed the next time they save something.
    }
    if (auth.user) {
      auth.setUser({ ...auth.user, onboardingCompleted: true })
    }
  }

  async function saveRoleChoice() {
    if (chosenRoles.length === 0 || savingRoles) return
    setSavingRoles(true)
    setRoleError(null)
    try {
      const { roles } = await completeRoleChoice(chosenRoles)
      setMe((prev) =>
        prev
          ? { ...prev, role: roles[0], roles, roleChoicePending: false }
          : prev
      )
      if (auth.user) auth.setUser({ ...auth.user, role: roles })
      setStage('splash')
    } catch (err) {
      setRoleError(
        err instanceof Error ? err.message : 'Could not save your roles'
      )
    }
    setSavingRoles(false)
  }

  async function skipAll() {
    await markComplete()
    navigate({ to: '/dashboard', replace: true })
  }

  async function advanceToSuccess() {
    await markComplete()
    setStage('success')
  }

  function goTo(path: '/dashboard' | '/teachers') {
    navigate({ to: path, replace: true })
  }

  if (stage === 'loading') {
    return (
      <div className='aurora fixed inset-0 z-50 grid place-items-center'>
        <div className='flex flex-col items-center gap-3'>
          <Skeleton className='h-10 w-10 rounded-full' />
          <Skeleton className='h-4 w-40' />
        </div>
      </div>
    )
  }

  return (
    <div className='aurora fixed inset-0 z-50 overflow-y-auto'>
      <div className='mx-auto flex min-h-full w-full max-w-4xl flex-col items-center justify-start px-5 pt-6 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:justify-center sm:px-8 sm:py-10'>
        {stage !== 'splash' && (
          <div className='mb-8 flex items-center gap-2' aria-hidden>
            <StepDot active={stage === 'role'} done={stage === 'success'} />
            <span className='h-px w-8 bg-border' />
            <StepDot active={stage === 'success'} done={stage === 'success'} />
          </div>
        )}

        {stage === 'choose-role' && (
          <div className='w-full max-w-md rounded-[2rem] border border-border/60 bg-card/90 p-6 shadow-soft backdrop-blur sm:p-8'>
            <h1 className='mb-2 text-center font-display text-2xl font-semibold tracking-tight'>
              Hi {name}, welcome to Abqi!
            </h1>
            <p className='mb-5 text-center text-sm text-muted-foreground'>
              Choose your roles to finish creating your account.
            </p>
            <RoleChoice value={chosenRoles} onChange={setChosenRoles} />
            {roleError && (
              <p role='alert' className='mt-3 text-center text-sm text-destructive'>
                {roleError}
              </p>
            )}
            <Button
              size='lg'
              variant='brand'
              className='mt-5 min-h-12 w-full'
              disabled={chosenRoles.length === 0 || savingRoles}
              aria-busy={savingRoles}
              onClick={() => void saveRoleChoice()}
            >
              {savingRoles ? 'Saving…' : 'Continue'}
            </Button>
          </div>
        )}

        {stage === 'splash' && (
          <SplashStage
            name={name}
            copy={copy}
            onStart={() => setStage('role')}
            onSkip={skipAll}
          />
        )}

        {stage === 'role' && (
          <div className='w-full max-w-2xl rounded-[2rem] border border-border/60 bg-card/90 p-6 shadow-soft backdrop-blur sm:p-8'>
            <div className='mb-6 flex items-center gap-3'>
              <img
                src={copy.image}
                alt=''
                className='size-14 shrink-0 rounded-2xl object-cover'
              />
              <div>
                <Badge variant='secondary'>{copy.label}</Badge>
                <h2 className='mt-1 font-display text-xl font-semibold tracking-tight'>
                  Let's get you set up
                </h2>
              </div>
            </div>

            {role === 'learner' && (
              <LearnerStep onDone={advanceToSuccess} onSkip={advanceToSuccess} />
            )}
            {role === 'parent' && (
              <ParentStep onDone={advanceToSuccess} onSkip={advanceToSuccess} />
            )}
            {role === 'teacher' && (
              <TeacherStep
                name={me?.name || auth.user?.name || ''}
                onDone={advanceToSuccess}
                onSkip={advanceToSuccess}
              />
            )}
          </div>
        )}

        {stage === 'success' && (
          <SuccessStage name={name} role={role} copy={copy} onGo={goTo} />
        )}
      </div>
    </div>
  )
}

function SplashStage({
  name,
  copy,
  onStart,
  onSkip,
}: {
  name: string
  copy: (typeof ROLE_COPY)[Role]
  onStart: () => void
  onSkip: () => void
}) {
  return (
    <div className='grid w-full items-center gap-6 sm:gap-10 lg:grid-cols-2 lg:gap-14'>
      <div className='relative mx-auto w-full max-w-[15rem] sm:max-w-sm lg:max-w-none'>
        <div
          aria-hidden
          className='absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-tint-lilac via-tint-mint to-tint-butter opacity-70 blur-2xl'
        />
        <img
          src='/images/brand/welcome-splash.webp'
          alt=''
          className='animate-float-slow w-full rounded-[2rem] shadow-float'
        />
      </div>
      <div className='text-center lg:text-start'>
        <Badge variant='secondary' className='gap-1.5'>
          <Sparkles className='size-3.5' /> Welcome to Abqi
        </Badge>
        <h1 className='mt-3 font-display text-2xl leading-[1.15] font-semibold tracking-tight sm:mt-4 sm:text-4xl'>
          Hi {name}, you're in! 🎉
        </h1>
        <p className='mx-auto mt-3 max-w-md text-base leading-7 text-muted-foreground lg:mx-0'>
          {copy.blurb}
        </p>
        <div className='mt-6 flex flex-col items-stretch justify-center gap-2 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 lg:justify-start'>
          <Button
            size='lg'
            variant='brand'
            className='min-h-12 gap-2'
            onClick={onStart}
          >
            Let's get started <ArrowRight className='size-4' />
          </Button>
          <Button size='lg' variant='ghost' className='min-h-12' onClick={onSkip}>
            Skip for now
          </Button>
        </div>
      </div>
    </div>
  )
}

function SuccessStage({
  name,
  role,
  copy,
  onGo,
}: {
  name: string
  role: Role
  copy: (typeof ROLE_COPY)[Role]
  onGo: (path: '/dashboard' | '/teachers') => void
}) {
  const primary =
    role === 'teacher'
      ? { label: 'Go to dashboard', path: '/dashboard' as const }
      : { label: 'Browse teachers', path: '/teachers' as const }

  return (
    <div className='flex w-full flex-col items-center text-center'>
      <img
        src='/images/brand/welcome-success.webp'
        alt=''
        className='animate-float-slow w-full max-w-[10rem] sm:max-w-[14rem]'
      />
      <Badge variant='secondary' className='mt-5 gap-1.5'>
        <CheckCircle2 className='size-3.5' /> All set
      </Badge>
      <h2 className='mt-3 font-display text-2xl font-semibold tracking-tight'>
        You're ready to go, {name}!
      </h2>
      <p className='mt-2 max-w-md text-sm leading-6 text-muted-foreground'>
        {copy.successCopy}
      </p>
      <div className='mt-6 flex w-full flex-col items-stretch justify-center gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3'>
        <Button
          size='lg'
          variant='brand'
          className='min-h-12 gap-2'
          onClick={() => onGo(primary.path)}
        >
          {primary.label} <ArrowRight className='size-4' />
        </Button>
        {primary.path !== '/dashboard' && (
          <Button size='lg' variant='outline' onClick={() => onGo('/dashboard')}>
            Go to dashboard
          </Button>
        )}
      </div>
    </div>
  )
}
