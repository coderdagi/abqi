import { useState } from 'react'
import {
  Baby,
  Briefcase,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserRound,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  CUSTOM_AREA_VALUE,
  areaSelectionFor,
  customAddressFromPrefs,
  resolveAreaSelection,
  validateCustomAddress,
  type CustomAddress,
} from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { AreaPicker } from '@/components/area-picker'
import {
  AREA_OPTIONS,
  EditorBanner,
  Field,
  FormError,
  NotesTextarea,
  SaveBar,
  SectionCard,
  SelectField,
  asString,
  initialsOf,
  prefsSection,
  useSaver,
  type EditorProps,
} from './shared'

const RELATIONSHIP_OPTIONS = [
  'Mother',
  'Father',
  'Guardian',
  'Other family member',
]
const CONTACT_OPTIONS = ['Phone call', 'Telegram', 'WhatsApp', 'Email']

export function ParentEditor({ me, email, onSaved }: EditorProps) {
  const profile = prefsSection(me, 'profile')
  const parent = prefsSection(me, 'parent')

  const initial = {
    name: me.name,
    phone: me.phone,
    username: asString(profile.username, me.email.split('@')[0]),
    bio: asString(profile.bio, asString(parent.bio)),
    relationship: RELATIONSHIP_OPTIONS.includes(asString(parent.relationship))
      ? asString(parent.relationship)
      : RELATIONSHIP_OPTIONS[0],
    occupation: asString(parent.occupation),
    ...(() => {
      const initialArea = areaSelectionFor(
        asString(parent.city),
        customAddressFromPrefs(parent.customAddress),
        AREA_OPTIONS[0]
      )
      return { city: initialArea.selection, customAddress: initialArea.custom }
    })(),
    contactMethod: CONTACT_OPTIONS.includes(asString(parent.contactMethod))
      ? asString(parent.contactMethod)
      : CONTACT_OPTIONS[0],
    contactDetail: asString(parent.contactDetail, me.email),
    childrenNotes: asString(parent.childrenNotes),
  }

  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const { saving, save } = useSaver(email, onSaved)
  const { t } = useI18n()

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
    if (
      form.contactMethod === 'Email' &&
      form.contactDetail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contactDetail.trim())
    ) {
      const issue = 'Enter a valid email address for email contact.'
      setError(issue)
      toast.error(issue)
      return
    }
    if (form.city === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(form.customAddress)
      if (issue) {
        setError(t(issue))
        toast.error(t(issue))
        return
      }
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
          },
          parent: {
            relationship: form.relationship,
            occupation: form.occupation.trim(),
            city: resolveAreaSelection(form.city, form.customAddress).area,
            customAddress: resolveAreaSelection(form.city, form.customAddress)
              .customAddress,
            contactMethod: form.contactMethod,
            contactDetail: form.contactDetail.trim(),
            childrenNotes: form.childrenNotes.trim(),
            bio: form.bio.trim(),
          },
        },
      },
      'Family profile saved'
    )
  }

  return (
    <form onSubmit={handleSubmit} className='space-y-4'>
      <EditorBanner
        icon={Users}
        eyebrow='Parent & guardian profile'
        title='Family profile'
        description='Keep your contact preferences and children’s learning notes in one place so teachers and the Abqi team can support your family smoothly.'
      >
        <Badge variant='secondary'>Parent / guardian</Badge>
      </EditorBanner>

      <FormError message={error} />

      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]'>
        <div className='min-w-0 space-y-4'>
          <SectionCard
            icon={UserRound}
            title='Your details'
            description='Your name and how we address you.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <Field label='Full name'>
                <Input
                  value={form.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder='e.g. Selam Tesfaye'
                  autoComplete='name'
                />
              </Field>
              <Field label='Username'>
                <Input
                  value={form.username}
                  onChange={(e) => update('username', e.target.value)}
                  placeholder='e.g. selam.t'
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
              <SelectField
                label='Relationship to child'
                value={form.relationship}
                onValueChange={(value) => update('relationship', value)}
                options={RELATIONSHIP_OPTIONS}
              />
              <Field label='Occupation (optional)' className='sm:col-span-2'>
                <Input
                  value={form.occupation}
                  onChange={(e) => update('occupation', e.target.value)}
                  placeholder='e.g. Nurse, Engineer, Business owner'
                />
              </Field>
            </div>
          </SectionCard>

          <SectionCard
            icon={Phone}
            title='Contact preferences'
            description='How teachers and Abqi support should reach you about lessons and payments.'
          >
            <div className='grid gap-3 sm:grid-cols-2'>
              <SelectField
                label='Preferred contact method'
                value={form.contactMethod}
                onValueChange={(value) => update('contactMethod', value)}
                options={CONTACT_OPTIONS}
              />
              <Field
                label={
                  form.contactMethod === 'Email'
                    ? 'Email address'
                    : form.contactMethod === 'Phone call'
                      ? 'Best phone number'
                      : `${form.contactMethod} handle / number`
                }
              >
                <Input
                  value={form.contactDetail}
                  onChange={(e) => update('contactDetail', e.target.value)}
                  placeholder={
                    form.contactMethod === 'Email'
                      ? 'you@example.com'
                      : form.contactMethod === 'Phone call'
                        ? '+251 9xx xxx xxx'
                        : `@your${form.contactMethod.toLowerCase()}`
                  }
                />
              </Field>
              <AreaPicker
                label='City / area'
                selection={form.city}
                onSelectionChange={(value) => update('city', value)}
                custom={form.customAddress}
                onCustomChange={(custom: CustomAddress) =>
                  update('customAddress', custom)
                }
                className='sm:col-span-2'
              />
            </div>
          </SectionCard>

          <SectionCard
            icon={Baby}
            title='Children & learning notes'
            description='Shared privately with the teachers you book.'
          >
            <Field
              label="Children's names, grades and needs"
              hint='Tell us what each child is studying and any support they need.'
            >
              <NotesTextarea
                value={form.childrenNotes}
                onChange={(value) => update('childrenNotes', value)}
                placeholder='e.g. Liya (Grade 8) — needs help with algebra and physics. Samuel (Grade 5) — reading practice.'
                rows={5}
              />
            </Field>
            <Field label='About you (optional)'>
              <NotesTextarea
                value={form.bio}
                onChange={(value) => update('bio', value)}
                placeholder='Anything teachers should know about your family’s schedule or preferences.'
                rows={3}
              />
            </Field>
          </SectionCard>
        </div>

        <aside className='space-y-4 lg:sticky lg:top-4 lg:self-start'>
          <section className='space-y-4 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-4 shadow-sm'>
            <div className='flex items-center gap-3'>
              <span className='grid size-12 shrink-0 place-items-center rounded-2xl bg-primary/15 text-base font-bold text-primary'>
                {initialsOf(form.name || 'Parent')}
              </span>
              <div className='min-w-0'>
                <p className='truncate font-semibold'>
                  {form.name || 'Your name'}
                </p>
                <p className='truncate text-xs text-muted-foreground'>
                  @{form.username || 'username'} · {form.relationship}
                </p>
              </div>
            </div>

            <div className='space-y-2 text-xs text-muted-foreground'>
              <p className='flex items-center gap-2'>
                <MapPin className='size-3.5 shrink-0' />
                <span className='truncate'>
                  {form.city === CUSTOM_AREA_VALUE
                    ? form.customAddress.subCity || form.customAddress.city
                    : form.city.split(',')[0]}
                </span>
              </p>
              <p className='flex items-center gap-2'>
                <MessageCircle className='size-3.5 shrink-0' />
                <span className='truncate'>
                  {form.contactMethod}
                  {form.contactDetail ? ` · ${form.contactDetail}` : ''}
                </span>
              </p>
              {form.occupation && (
                <p className='flex items-center gap-2'>
                  <Briefcase className='size-3.5 shrink-0' />
                  <span className='truncate'>{form.occupation}</span>
                </p>
              )}
            </div>

            <div className='rounded-xl border border-border bg-background/70 p-3'>
              <p className='flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase'>
                <HeartHandshake className='size-3.5 text-primary' />
                Family notes
              </p>
              <p className='mt-1.5 max-h-40 overflow-y-auto text-xs leading-5 whitespace-pre-line text-muted-foreground'>
                {form.childrenNotes ||
                  'Add your children’s names, grades and learning needs here.'}
              </p>
            </div>

            <div className='flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-[11px] leading-4 text-muted-foreground'>
              <ShieldCheck className='mt-0.5 size-3.5 shrink-0 text-primary' />
              <span>
                This card is private. Only teachers you book with can see your
                contact details.
              </span>
            </div>
          </section>
        </aside>
      </div>

      <SaveBar saving={saving} label='Save family profile' onReset={reset} />
    </form>
  )
}
