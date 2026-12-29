import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  Baby,
  BookOpen,
  Building2,
  CheckCircle2,
  Crown,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  PERMISSION_LABELS,
  PERMISSION_MATRIX,
  permissionsForRole,
  type Permission,
} from '@/lib/permissions'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  AREA_OPTIONS,
  EditorBanner,
  Field,
  FormError,
  NotesTextarea,
  SaveBar,
  SectionCard,
  asString,
  asStringArray,
  initialsOf,
  isValidLink,
  prefsSection,
  useSaver,
  type EditorProps,
} from './shared'

const ALL_PERMISSIONS = Object.keys(PERMISSION_MATRIX) as Permission[]

const ROLE_POWERS = [
  {
    key: 'student',
    title: 'Student powers',
    icon: GraduationCap,
    description:
      'Search teachers, book lessons, preview materials and track progress.',
    links: [
      { label: 'Dashboard', to: '/dashboard' },
      { label: 'Find teachers', to: '/teachers' },
      { label: 'Bookings', to: '/bookings' },
      { label: 'Materials', to: '/materials' },
      { label: 'Documents', to: '/documents' },
      { label: 'Progress', to: '/progress' },
    ],
  },
  {
    key: 'parent',
    title: 'Parent powers',
    icon: Baby,
    description: 'Manage children, attendance, payments and family notes.',
    links: [
      { label: 'Children', to: '/children' },
      { label: 'Attendance', to: '/attendance' },
      { label: 'Payments', to: '/payments' },
      { label: 'Lessons', to: '/lessons' },
    ],
  },
  {
    key: 'teacher',
    title: 'Teacher powers',
    icon: BookOpen,
    description:
      'Answer requests, schedule lessons, run live classes and upload materials.',
    links: [
      { label: 'Requests', to: '/requests' },
      { label: 'Schedule', to: '/schedule' },
      { label: 'Live classes', to: '/live' },
      { label: 'Materials', to: '/materials' },
      { label: 'Earnings', to: '/earnings' },
      { label: 'Onboarding', to: '/onboarding' },
    ],
  },
  {
    key: 'admin',
    title: 'Admin powers',
    icon: ShieldCheck,
    description:
      'Approve teachers, verify payments, oversee bookings and audit the platform.',
    links: [
      { label: 'Overview', to: '/admin' },
      { label: 'Teachers', to: '/admin/teachers' },
      { label: 'Payments', to: '/admin/payments' },
      { label: 'Bookings', to: '/admin/bookings' },
      { label: 'Payouts', to: '/admin/payouts' },
      { label: 'Rides', to: '/admin/rides' },
      { label: 'Users', to: '/users' },
      { label: 'Subjects & exams', to: '/admin/subjects' },
      { label: 'Reports', to: '/admin/reports' },
      { label: 'Audit', to: '/admin/audit' },
    ],
  },
] as const

export function OwnerEditor({ me, email, onSaved }: EditorProps) {
  const profile = prefsSection(me, 'profile')
  const owner = prefsSection(me, 'owner')

  const initial = {
    name: me.name,
    phone: me.phone,
    username: asString(profile.username, me.email.split('@')[0]),
    bio: asString(profile.bio, asString(owner.bio)),
    orgName: asString(owner.orgName, 'Abqi'),
    supportEmail: asString(owner.supportEmail, me.email),
    tagline: asString(
      owner.tagline,
      'Find the right teacher, learn with confidence.'
    ),
    city: AREA_OPTIONS.includes(asString(owner.city))
      ? asString(owner.city)
      : AREA_OPTIONS[0],
    website: asString(owner.website) || asStringArray(profile.urls)[0] || '',
  }

  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const { saving, save } = useSaver(email, onSaved)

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
    if (form.orgName.trim().length < 2) {
      const issue = 'Organization name must be at least 2 characters.'
      setError(issue)
      toast.error(issue)
      return
    }
    if (
      form.supportEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.supportEmail.trim())
    ) {
      const issue = 'Support email must be a valid email address.'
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
          owner: {
            orgName: form.orgName.trim(),
            supportEmail: form.supportEmail.trim(),
            tagline: form.tagline.trim(),
            city: form.city,
            website: form.website.trim(),
            bio: form.bio.trim(),
          },
        },
      },
      'Owner profile saved'
    )
  }

  const allowed = permissionsForRole('owner')

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <EditorBanner
        icon={Crown}
        eyebrow='Owner super profile'
        title='Platform owner profile'
        description='As owner you hold every power of every role — student, parent, teacher and admin — plus organization-wide settings. Your navigation shows all role workspaces together.'
      >
        <div className='flex flex-wrap items-center gap-2'>
          <Badge className='gap-1'>
            <Sparkles className='size-3' />
            All role powers
          </Badge>
          <Badge variant='outline'>Owner</Badge>
        </div>
      </EditorBanner>

      <FormError message={error} />

      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]'>
        <div className='min-w-0 space-y-4'>
          <SectionCard
            icon={Crown}
            title='Owner identity'
            description='Your personal details as the platform founder.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <Field label='Full name'>
                <Input
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder='e.g. Abqi Founder'
                  autoComplete='name'
                />
              </Field>
              <Field label='Username'>
                <Input
                  value={form.username}
                  onChange={(e) => update('username', e.target.value)}
                  placeholder='e.g. founder'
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
              <Field label='Website (optional)'>
                <Input
                  type='url'
                  value={form.website}
                  onChange={(e) => update('website', e.target.value)}
                  placeholder='https://abqi.org.et'
                />
              </Field>
            </div>
            <Field label='Founder note (optional)'>
              <NotesTextarea
                value={form.bio}
                onChange={(value) => update('bio', value)}
                placeholder='A short note about you and the mission of the platform.'
                rows={3}
              />
            </Field>
          </SectionCard>

          <SectionCard
            icon={Building2}
            title='Organization & platform'
            description='Public-facing details shown in communications and support pages.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <Field label='Organization name'>
                <Input
                  value={form.orgName}
                  onChange={(e) => update('orgName', e.target.value)}
                  placeholder='Abqi'
                />
              </Field>
              <Field label='Support email'>
                <Input
                  type='email'
                  value={form.supportEmail}
                  onChange={(e) => update('supportEmail', e.target.value)}
                  placeholder='support@abqi.org.et'
                />
              </Field>
              <Field label='Tagline' className='sm:col-span-2'>
                <Input
                  value={form.tagline}
                  onChange={(e) => update('tagline', e.target.value)}
                  placeholder='Find the right teacher, learn with confidence.'
                  maxLength={120}
                />
              </Field>
              <Field label='Head office area'>
                <Input
                  value={form.city}
                  onChange={(e) => update('city', e.target.value)}
                  placeholder={AREA_OPTIONS[0]}
                  list='owner-city-options'
                />
                <datalist id='owner-city-options'>
                  {AREA_OPTIONS.map((area) => (
                    <option key={area} value={area} />
                  ))}
                </datalist>
              </Field>
            </div>
          </SectionCard>
        </div>

        <aside className='space-y-4 lg:sticky lg:top-4 lg:self-start'>
          <section className='space-y-3 rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-sm'>
            <div className='flex items-center gap-3'>
              <span className='grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-base font-bold text-primary-foreground'>
                {initialsOf(form.name || 'Owner')}
              </span>
              <div className='min-w-0'>
                <p className='truncate font-semibold'>
                  {form.name || 'Owner name'}
                </p>
                <p className='truncate text-xs text-muted-foreground'>
                  @{form.username || 'username'} · Owner
                </p>
              </div>
            </div>
            <div className='rounded-xl border border-border bg-background/70 p-3'>
              <p className='text-sm font-semibold'>{form.orgName || 'Abqi'}</p>
              <p className='mt-0.5 text-xs leading-5 text-muted-foreground'>
                {form.tagline || 'Your platform tagline appears here.'}
              </p>
            </div>
            <div className='space-y-2 text-xs text-muted-foreground'>
              {(form.supportEmail || me.email) && (
                <p className='flex items-center gap-2'>
                  <Mail className='size-3.5 shrink-0' />
                  <span className='truncate'>
                    {form.supportEmail || me.email}
                  </span>
                </p>
              )}
              <p className='flex items-center gap-2'>
                <MapPin className='size-3.5 shrink-0' />
                <span className='truncate'>{form.city.split(',')[0]}</span>
              </p>
              {form.website && (
                <p className='flex items-center gap-2'>
                  <Globe className='size-3.5 shrink-0' />
                  <span className='truncate'>{form.website}</span>
                </p>
              )}
              {form.phone && (
                <p className='flex items-center gap-2'>
                  <Phone className='size-3.5 shrink-0' />
                  <span className='truncate'>{form.phone}</span>
                </p>
              )}
            </div>
          </section>

          <SectionCard
            icon={ShieldCheck}
            title='Power summary'
            description='Owner grants and inherited abilities.'
          >
            <div className='grid grid-cols-2 gap-2'>
              <div className='rounded-xl border border-border bg-background/70 px-3 py-2'>
                <p className='text-[11px] font-medium tracking-wide text-muted-foreground uppercase'>
                  Roles inherited
                </p>
                <p className='mt-0.5 text-sm font-semibold'>5 of 5</p>
              </div>
              <div className='rounded-xl border border-border bg-background/70 px-3 py-2'>
                <p className='text-[11px] font-medium tracking-wide text-muted-foreground uppercase'>
                  Permissions
                </p>
                <p className='mt-0.5 text-sm font-semibold'>
                  {allowed.length}/{ALL_PERMISSIONS.length}
                </p>
              </div>
            </div>
            <p className='text-xs leading-5 text-muted-foreground'>
              Student, parent, teacher and admin menus, pages and actions are
              all available from your sidebar.
            </p>
          </SectionCard>
        </aside>
      </div>

      <SectionCard
        icon={Sparkles}
        title='All role powers'
        description='Jump straight into any role’s workspace — every link below is unlocked for the owner.'
      >
        <div className='grid gap-3 sm:grid-cols-2'>
          {ROLE_POWERS.map((group) => (
            <div
              key={group.key}
              className='rounded-xl border border-border bg-background/60 p-3'
            >
              <div className='flex items-center gap-2'>
                <span className='grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary'>
                  <group.icon className='size-4' />
                </span>
                <p className='text-sm font-semibold'>{group.title}</p>
              </div>
              <p className='mt-1.5 text-xs leading-5 text-muted-foreground'>
                {group.description}
              </p>
              <div className='mt-2.5 flex flex-wrap gap-1.5'>
                {group.links.map((link) => (
                  <Link
                    key={`${group.key}-${link.to}`}
                    to={link.to}
                    className='inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground'
                  >
                    {link.label}
                    <ArrowRight className='size-3' />
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        icon={CheckCircle2}
        title='Complete permission matrix'
        description='Every permission on the platform is active for the owner role.'
      >
        <ul className='grid gap-2 sm:grid-cols-2'>
          {ALL_PERMISSIONS.map((permission) => (
            <li
              key={permission}
              className='flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs'
            >
              <CheckCircle2 className='mt-0.5 size-4 shrink-0 text-primary' />
              <div className='min-w-0'>
                <p className='font-medium text-foreground'>
                  {PERMISSION_LABELS[permission]}
                </p>
                <p className='mt-0.5 font-mono text-[10px] text-muted-foreground'>
                  {permission}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </SectionCard>

      <SaveBar saving={saving} label='Save owner profile' onReset={reset} />
    </form>
  )
}
