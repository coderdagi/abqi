import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ClipboardCheck,
  Phone,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * Phase 3 first-time guidance (plan.md): a skippable 3-card welcome shown
 * once per user, plus one role-based first action at the top of home.
 *
 * "Shown once" is a per-user localStorage flag — no migration and no
 * profile write. The key carries the signed-in user's id (accountNo,
 * falling back to email) so a second account on the same phone still
 * sees its own welcome. If storage is unavailable the welcome simply
 * shows again next visit; nothing else breaks.
 */

const WELCOME_SEEN_PREFIX = 'abqi_welcome_seen:'

function welcomeSeen(userKey: string): boolean {
  try {
    return localStorage.getItem(WELCOME_SEEN_PREFIX + userKey) === '1'
  } catch {
    return false
  }
}

function markWelcomeSeen(userKey: string) {
  try {
    localStorage.setItem(WELCOME_SEEN_PREFIX + userKey, '1')
  } catch {
    // Storage unavailable — the welcome will show again; not an error.
  }
}

type FirstAction = {
  to: '/teachers' | '/requests' | '/admin/payments'
  titleKey: string
  descKey: string
}

function firstActionFor(role: string | undefined): FirstAction {
  if (role === 'teacher') {
    return {
      to: '/requests',
      titleKey: 'phase3.first_teacher_title',
      descKey: 'phase3.first_teacher_desc',
    }
  }
  if (role === 'admin' || role === 'owner') {
    return {
      to: '/admin/payments',
      titleKey: 'phase3.first_admin_title',
      descKey: 'phase3.first_admin_desc',
    }
  }
  // student, parent, trainee, and any other signed-in role
  return {
    to: '/teachers',
    titleKey: 'phase3.first_student_title',
    descKey: 'phase3.first_student_desc',
  }
}

/** The one main next step for this role, first on the home screen. */
export function RoleFirstAction({ role }: { role: string | undefined }) {
  const { t } = useI18n()
  const action = firstActionFor(role)
  return (
    <Card>
      <CardContent className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
        <div className='min-w-0'>
          <p className='text-base font-semibold'>{t(action.titleKey)}</p>
          <p className='mt-0.5 text-sm text-muted-foreground'>
            {t(action.descKey)}
          </p>
        </div>
        <Button asChild size='lg' className='min-h-11 w-full shrink-0 sm:w-auto'>
          <Link to={action.to}>
            {t(action.titleKey)} <ArrowRight className='size-4' />
          </Link>
        </Button>
      </CardContent>
    </Card>
  )
}

/** 3-card welcome: Find a teacher → Send request → Pay only after accept. */
export function FirstTimeWelcome({
  userKey,
  role,
}: {
  userKey: string
  role: string | undefined
}) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(() => !welcomeSeen(userKey))
  if (!visible) return null

  const steps = [
    {
      icon: Search,
      titleKey: 'phase3.step1_title',
      descKey: 'phase3.step1_desc',
    },
    {
      icon: Send,
      titleKey: 'phase3.step2_title',
      descKey: 'phase3.step2_desc',
    },
    {
      icon: ShieldCheck,
      titleKey: 'phase3.step3_title',
      descKey: 'phase3.step3_desc',
    },
  ]
  const action = firstActionFor(role)

  function dismiss() {
    markWelcomeSeen(userKey)
    setVisible(false)
  }

  return (
    <Card aria-label={t('phase3.welcome_title')}>
      <CardHeader className='gap-1.5'>
        <CardTitle className='text-lg'>{t('phase3.welcome_title')}</CardTitle>
        <p className='text-sm text-muted-foreground'>
          {t('phase3.welcome_sub')}
        </p>
      </CardHeader>
      <CardContent className='space-y-4'>
        <ol className='grid gap-3 sm:grid-cols-3'>
          {steps.map((step, index) => (
            <li
              key={step.titleKey}
              className='rounded-xl border bg-card p-4'
            >
              <span className='grid size-10 place-items-center rounded-full bg-brand-soft text-brand'>
                <step.icon className='size-5' />
              </span>
              <p className='mt-2 text-sm font-semibold'>
                {index + 1}. {t(step.titleKey)}
              </p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                {t(step.descKey)}
              </p>
            </li>
          ))}
        </ol>
        <div className='flex flex-wrap items-center gap-2'>
          <Button
            asChild
            size='lg'
            className='min-h-11 w-full sm:w-auto'
            onClick={dismiss}
          >
            <Link to={action.to}>
              {t('phase3.start')} <ArrowRight className='size-4' />
            </Link>
          </Button>
          <Button
            type='button'
            variant='outline'
            className='min-h-11'
            onClick={dismiss}
          >
            {t('phase3.skip')}
          </Button>
          <Button asChild variant='ghost' className='min-h-11'>
            <Link to='/help-center' onClick={dismiss}>
              <ClipboardCheck className='me-1 size-4' />
              {t('phase3.help_answers')}
            </Link>
          </Button>
          <a
            href='tel:+251995270894'
            className='inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-brand underline-offset-4 hover:underline'
          >
            <Phone className='size-4' /> {t('easy.need_help_call')} 0995270894
          </a>
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * Welcome (once) + role first action, rendered above the existing role
 * dashboard so its real data below is untouched.
 */
export function DashboardIntro({
  userKey,
  role,
}: {
  userKey: string
  role: string | undefined
}) {
  return (
    <div className='mx-auto w-full max-w-[92rem] space-y-4 px-4 pt-4 sm:px-6 lg:px-8'>
      <FirstTimeWelcome userKey={userKey} role={role} />
      <RoleFirstAction role={role} />
    </div>
  )
}
