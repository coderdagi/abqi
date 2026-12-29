import { useState } from 'react'
import {
  Building2,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserCog,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  PERMISSION_LABELS,
  PERMISSION_MATRIX,
  permissionsForRole,
  type Permission,
} from '@/lib/permissions'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  EditorBanner,
  Field,
  FormError,
  NotesTextarea,
  SaveBar,
  SectionCard,
  SelectField,
  asString,
  asStringArray,
  initialsOf,
  isValidLink,
  prefsSection,
  useSaver,
  type EditorProps,
} from './shared'

const DEPARTMENT_OPTIONS = [
  'Operations',
  'Academics',
  'Finance',
  'Customer support',
  'Trust & safety',
  'Growth & partnerships',
]

const TIMEZONE_OPTIONS = [
  'Africa/Addis_Ababa (EAT, UTC+3)',
  'Africa/Nairobi (EAT, UTC+3)',
  'UTC',
  'Europe/London',
  'Asia/Dubai',
  'America/New_York',
]

const ALL_PERMISSIONS = Object.keys(PERMISSION_MATRIX) as Permission[]

export function AdminEditor({ me, email, onSaved }: EditorProps) {
  const profile = prefsSection(me, 'profile')
  const admin = prefsSection(me, 'admin')

  const initial = {
    name: me.name,
    phone: me.phone,
    username: asString(profile.username, me.email.split('@')[0]),
    bio: asString(profile.bio, asString(admin.bio)),
    title: asString(admin.title, 'Platform Administrator'),
    department: DEPARTMENT_OPTIONS.includes(asString(admin.department))
      ? asString(admin.department)
      : DEPARTMENT_OPTIONS[0],
    timezone: TIMEZONE_OPTIONS.includes(asString(admin.timezone))
      ? asString(admin.timezone)
      : TIMEZONE_OPTIONS[0],
    escalationContact: asString(admin.escalationContact),
    website: asStringArray(profile.urls)[0] ?? '',
  }

  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const { saving, save } = useSaver(email, onSaved)

  const allowed = permissionsForRole('admin')

  function update<K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function reset() {
    setForm(initial)
    setError('')
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (form.name.trim().length < 2) {
      const issue = 'Please enter your full name (at least 2 characters).'
      setError(issue)
      toast.error(issue)
      return
    }
    if (form.username.trim().length < 2) {
      const issue = 'Your username must be at least 2 characters.'
      setError(issue)
      toast.error(issue)
      return
    }
    if (form.website.trim() && !isValidLink(form.website)) {
      const issue = 'Website must be a valid http(s) URL or /path.'
      setError(issue)
      toast.error(issue)
      return
    }
    if (
      form.escalationContact.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.escalationContact.trim())
    ) {
      const issue = 'Escalation contact must be a valid email address.'
      setError(issue)
      toast.error(issue)
      return
    }
    setError('')
    await save(
      {
        name: form.name.trim(),
        phone: form.phone.trim(),
        prefs: {
          profile: {
            username: form.username.trim(),
            bio: form.bio.trim(),
            urls: form.website.trim() ? [form.website.trim()] : [],
          },
          admin: {
            title: form.title.trim(),
            department: form.department,
            timezone: form.timezone,
            escalationContact: form.escalationContact.trim(),
            bio: form.bio.trim(),
          },
        },
      },
      'Admin profile saved'
    )
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <EditorBanner
        icon={ShieldCheck}
        eyebrow='Administrator profile'
        title='Operations profile'
        description='Your internal identity across the admin workspace. Permissions are managed by the platform owner and shown below for reference.'
      >
        <div className='flex items-center gap-2'>
          <Badge variant='secondary'>
            {allowed.length}/{ALL_PERMISSIONS.length} permissions
          </Badge>
          <Badge variant='outline'>Admin</Badge>
        </div>
      </EditorBanner>

      <FormError message={error} />

      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]'>
        <div className='min-w-0 space-y-4'>
          <SectionCard
            icon={UserCog}
            title='Admin identity'
            description='Shown in the audit log and internal notes.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <Field label='Full name'>
                <Input
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder='e.g. Abqi Admin'
                  autoComplete='name'
                />
              </Field>
              <Field label='Username'>
                <Input
                  value={form.username}
                  onChange={(e) => update('username', e.target.value)}
                  placeholder='e.g. admin.ops'
                />
              </Field>
              <Field label='Phone number'>
                <Input
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  placeholder='+251 9xx xxx xxx'
                  inputMode='tel'
                />
              </Field>
              <Field label='Internal website / docs (optional)'>
                <Input
                  type='url'
                  value={form.website}
                  onChange={(e) => update('website', e.target.value)}
                  placeholder='https://...'
                />
              </Field>
            </div>
          </SectionCard>

          <SectionCard
            icon={Building2}
            title='Role inside the team'
            description='Used for routing escalations and task assignments.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <Field label='Job title'>
                <Input
                  value={form.title}
                  onChange={(e) => update('title', e.target.value)}
                  placeholder='e.g. Operations Lead'
                />
              </Field>
              <SelectField
                label='Department'
                value={form.department}
                onValueChange={(value) => update('department', value)}
                options={DEPARTMENT_OPTIONS}
              />
              <SelectField
                label='Timezone'
                value={form.timezone}
                onValueChange={(value) => update('timezone', value)}
                options={TIMEZONE_OPTIONS}
              />
              <Field
                label='Escalation contact'
                hint='Who to notify for urgent issues (owner email).'
              >
                <Input
                  type='email'
                  value={form.escalationContact}
                  onChange={(e) => update('escalationContact', e.target.value)}
                  placeholder='owner@abqi.com'
                />
              </Field>
            </div>
            <Field label='About your role (optional)'>
              <NotesTextarea
                value={form.bio}
                onChange={(value) => update('bio', value)}
                placeholder='What you handle on the platform…'
                rows={3}
              />
            </Field>
          </SectionCard>

          <SectionCard
            icon={KeyRound}
            title='Permission overview'
            description='Read-only. The owner can grant admin powers.'
          >
            <ul className='grid gap-2 sm:grid-cols-2'>
              {ALL_PERMISSIONS.map((permission) => {
                const ok = allowed.includes(permission)
                return (
                  <li
                    key={permission}
                    className={cn(
                      'flex items-start gap-2 rounded-xl border px-3 py-2 text-xs',
                      ok
                        ? 'border-primary/20 bg-primary/5'
                        : 'border-border bg-muted/30 text-muted-foreground'
                    )}
                  >
                    {ok ? (
                      <CheckCircle2 className='mt-0.5 size-4 shrink-0 text-primary' />
                    ) : (
                      <XCircle className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
                    )}
                    <div className='min-w-0'>
                      <p className='font-medium text-foreground'>
                        {PERMISSION_LABELS[permission]}
                      </p>
                      <p className='mt-0.5 font-mono text-[10px] text-muted-foreground'>
                        {permission}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className='rounded-xl border border-border bg-background/60 px-3 py-2 text-xs leading-5 text-muted-foreground'>
              The <strong className='font-medium text-foreground'>owner</strong>{' '}
              role holds every permission above plus{' '}
              <code className='font-mono text-[11px]'>
                manage_admins_settings
              </code>
              , and inherits all student, parent and teacher abilities.
            </p>
          </SectionCard>
        </div>

        <aside className='space-y-4 lg:sticky lg:top-4 lg:self-start'>
          <section className='space-y-3 rounded-2xl border border-primary/20 bg-card p-4 shadow-sm'>
            <div className='flex items-center gap-3'>
              <span className='grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/10 text-base font-bold text-primary'>
                {initialsOf(form.name || 'Admin')}
              </span>
              <div className='min-w-0'>
                <p className='truncate font-semibold'>
                  {form.name || 'Admin name'}
                </p>
                <p className='truncate text-xs text-muted-foreground'>
                  {form.title || 'Administrator'}
                </p>
              </div>
            </div>
            <div className='space-y-2 border-t pt-3 text-xs text-muted-foreground'>
              <p className='flex items-center gap-2'>
                <Building2 className='size-3.5 shrink-0' />
                <span className='truncate'>{form.department}</span>
              </p>
              <p className='flex items-center gap-2'>
                <Clock className='size-3.5 shrink-0' />
                <span className='truncate'>{form.timezone.split(' (')[0]}</span>
              </p>
              {me.email && (
                <p className='flex items-center gap-2'>
                  <Mail className='size-3.5 shrink-0' />
                  <span className='truncate'>{me.email}</span>
                </p>
              )}
              {form.phone && (
                <p className='flex items-center gap-2'>
                  <Phone className='size-3.5 shrink-0' />
                  <span className='truncate'>{form.phone}</span>
                </p>
              )}
              {form.escalationContact && (
                <p className='flex items-center gap-2'>
                  <Globe className='size-3.5 shrink-0' />
                  <span className='truncate'>{form.escalationContact}</span>
                </p>
              )}
            </div>
            <div className='rounded-xl border border-border bg-muted/30 px-3 py-2 text-[11px] leading-4 text-muted-foreground'>
              Admins can manage teachers, payments, bookings and users.
              Owner-only settings stay locked.
            </div>
          </section>
        </aside>
      </div>

      <SaveBar saving={saving} label='Save admin profile' onReset={reset} />
    </form>
  )
}
