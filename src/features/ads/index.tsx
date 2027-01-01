import { useEffect, useMemo, useState } from 'react'
import {
  Clock,
  MapPin,
  Megaphone,
  Search,
  ShieldCheck,
  Video,
} from 'lucide-react'
import { toast } from 'sonner'
import { uiAds } from '@/assets/ui-ads'
import { useAuthStore } from '@/stores/auth-store'
import {
  createAd,
  deleteAd,
  fetchAd,
  fetchAds,
  fetchManageableAds,
  setAdStatus,
  updateAd,
  type AdFormat,
  type AdInput,
  type TeacherAd,
} from '@/lib/ads'
import { createBooking } from '@/lib/bookings'
import { fetchMyChildren, type Child } from '@/lib/children'
import {
  CUSTOM_AREA_VALUE,
  areaSelectionFor,
  customAreaOptions,
  emptyCustomAddress,
  resolveAreaSelection,
  validateCustomAddress,
  type CustomAddress,
} from '@/lib/custom-address'
import {
  bannerForSubject,
  defaultBanners,
  isDefaultImage,
} from '@/lib/default-images'
import { useI18n } from '@/lib/i18n'
import { uploadOwnImage } from '@/lib/image-upload'
import {
  formatPrice,
  priceTypes,
  priceUnit,
  quantityMax,
  quantityStep,
  type PriceType,
} from '@/lib/pricing'
import { areas, subjects } from '@/lib/reference-data'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { AreaPicker } from '@/components/area-picker'

const formatLabel: Record<AdFormat, string> = {
  online: 'Online',
  'in-person': 'In person',
  both: 'Online or in person',
}

function price(ad: TeacherAd) {
  return ad.priceEtb > 0
    ? formatPrice(ad.priceEtb, ad.priceType)
    : 'Price on request'
}

function AdCard({ ad }: { ad: TeacherAd }) {
  return (
    <a
      href={`/ad/${ad.id}`}
      className='overflow-hidden rounded-xl border bg-card transition'
    >
      {ad.imageUrls[0] ? (
        <img
          src={ad.imageUrls[0]}
          alt={ad.title}
          className='h-44 w-full object-cover'
        />
      ) : (
        <div className='grid h-44 place-items-center bg-muted text-muted-foreground'>
          <Megaphone className='size-10' />
        </div>
      )}
      <div className='space-y-2 p-4'>
        <p className='text-lg font-bold text-primary'>{price(ad)}</p>
        <h2 className='line-clamp-2 font-semibold'>{ad.title}</h2>
        <p className='flex flex-wrap gap-2 text-sm text-muted-foreground'>
          <Badge variant='secondary'>{ad.subject}</Badge>
          {ad.level && <Badge variant='outline'>{ad.level}</Badge>}
          <span className='inline-flex items-center gap-1'>
            <Video className='size-4' /> {formatLabel[ad.format]}
          </span>
          {ad.area && (
            <span className='inline-flex items-center gap-1'>
              <MapPin className='size-4' /> {ad.area}
            </span>
          )}
          <span className='inline-flex items-center gap-1'>
            <Clock className='size-4' /> {ad.durationMinutes} min
          </span>
        </p>
        <p className='flex items-center gap-2 text-sm'>
          <Avatar className='size-7'>
            {ad.teacherAvatar ? (
              <AvatarImage src={ad.teacherAvatar} alt={ad.teacherName} />
            ) : null}
            <AvatarFallback>
              {ad.teacherName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {ad.teacherName}
          <ShieldCheck
            className='size-4 text-teal'
            aria-label='Verified teacher'
          />
        </p>
      </div>
    </a>
  )
}

const emptyForm: AdInput = {
  title: '',
  subject: 'Mathematics',
  description: '',
  priceEtb: 0,
  priceType: 'lesson',
  format: 'online',
  area: '',
  level: '',
  durationMinutes: 60,
  imageUrls: [],
  status: 'active',
}

function AdForm({
  initial,
  onDone,
}: {
  initial?: TeacherAd
  onDone: () => void
}) {
  const [form, setForm] = useState<AdInput>(
    initial
      ? {
          title: initial.title,
          subject: initial.subject,
          description: initial.description,
          priceEtb: initial.priceEtb,
          priceType: initial.priceType,
          format: initial.format,
          area: initial.area,
          level: initial.level,
          durationMinutes: initial.durationMinutes,
          imageUrls: initial.imageUrls,
          status: initial.status === 'paused' ? 'paused' : 'active',
        }
      : emptyForm
  )
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<AdInput>) => setForm((f) => ({ ...f, ...patch }))
  const [initialArea] = useState(() =>
    areaSelectionFor(initial?.area, initial?.customAddress, '')
  )
  const [areaSelection, setAreaSelection] = useState(initialArea.selection)
  const [customAddress, setCustomAddress] = useState<CustomAddress>(
    initialArea.custom
  )
  const [banner, setBanner] = useState<string>(
    initial?.imageUrls.find((u) => isDefaultImage(u)) ?? ''
  )

  async function addImages(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    try {
      const urls: string[] = []
      for (const file of [...files].slice(0, 6 - form.imageUrls.length)) {
        urls.push(await uploadOwnImage('ad-images', file, 1280))
      }
      set({ imageUrls: [...form.imageUrls, ...urls] })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Image upload failed')
    } finally {
      setBusy(false)
    }
  }

  async function submit() {
    if (form.title.trim().length < 5)
      return toast.error('Give your ad a clear title.')
    if (areaSelection === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(customAddress)
      if (issue) return toast.error(t(issue))
    }
    const resolved = resolveAreaSelection(areaSelection, customAddress)
    const photos = form.imageUrls.filter((u) => !isDefaultImage(u))
    const payload: AdInput = {
      ...form,
      imageUrls: photos.length
        ? photos
        : [banner || bannerForSubject(form.subject)],
      area: resolved.area,
      customAddress: resolved.customAddress,
    }
    setBusy(true)
    const { error } = initial
      ? await updateAd(initial.id, payload)
      : await createAd(payload)
    setBusy(false)
    if (error) return toast.error(error)
    toast.success(initial ? 'Ad updated' : 'Ad posted')
    onDone()
  }

  return (
    <div className='space-y-3 rounded-xl border bg-card p-4'>
      <h3 className='font-semibold'>
        {initial ? 'Edit ad' : 'Post a course ad'}
      </h3>
      <div className='space-y-1.5'>
        <Label>Title</Label>
        <Input
          value={form.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder='e.g. Grade 12 Mathematics exam preparation'
        />
      </div>
      <div className='grid gap-3 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label>Subject</Label>
          <select
            className='h-10 w-full rounded-md border bg-background px-3'
            value={form.subject}
            onChange={(e) => set({ subject: e.target.value })}
          >
            {subjects.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className='space-y-1.5'>
          <Label>Level / grade</Label>
          <Input
            value={form.level}
            onChange={(e) => set({ level: e.target.value })}
            placeholder='e.g. Grades 9–12'
          />
        </div>
        <div className='space-y-1.5'>
          <Label>Price (ETB)</Label>
          <Input
            type='number'
            min={0}
            value={form.priceEtb}
            onChange={(e) => set({ priceEtb: Number(e.target.value) || 0 })}
          />
        </div>
        <div className='space-y-1.5'>
          <Label>Price type</Label>
          <select
            className='h-10 w-full rounded-md border bg-background px-3'
            value={form.priceType}
            onChange={(e) => set({ priceType: e.target.value as PriceType })}
          >
            {priceTypes.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className='space-y-1.5'>
          <Label>Lesson length (minutes)</Label>
          <Input
            type='number'
            min={15}
            max={600}
            value={form.durationMinutes}
            onChange={(e) =>
              set({ durationMinutes: Number(e.target.value) || 60 })
            }
          />
        </div>
        <div className='space-y-1.5'>
          <Label>Format</Label>
          <select
            className='h-10 w-full rounded-md border bg-background px-3'
            value={form.format}
            onChange={(e) => set({ format: e.target.value as AdFormat })}
          >
            <option value='online'>Online</option>
            <option value='in-person'>In person</option>
            <option value='both'>Online or in person</option>
          </select>
        </div>
        <AreaPicker
          label='Area'
          selection={areaSelection}
          onSelectionChange={setAreaSelection}
          custom={customAddress}
          onCustomChange={setCustomAddress}
          emptyLabel='Online / not set'
          className='sm:col-span-2'
        />
      </div>
      <div className='space-y-1.5'>
        <Label>Description</Label>
        <Textarea
          value={form.description}
          onChange={(e) => set({ description: e.target.value })}
          placeholder='What will students learn? Your experience, schedule, what is included…'
          rows={5}
        />
      </div>
      <div className='space-y-2'>
        <Label>Photos (up to 6)</Label>
        <div className='flex flex-wrap gap-2'>
          {form.imageUrls.map((url) => (
            <span key={url} className='relative'>
              <img
                src={url}
                alt=''
                className='h-20 w-28 rounded-lg object-cover'
              />
              <button
                type='button'
                aria-label='Remove photo'
                className='absolute top-1 right-1 rounded-full bg-black/70 px-2 text-white'
                onClick={() =>
                  set({ imageUrls: form.imageUrls.filter((u) => u !== url) })
                }
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <Input
          type='file'
          accept='image/jpeg,image/png,image/webp'
          multiple
          disabled={busy || form.imageUrls.length >= 6}
          onChange={(e) => addImages(e.target.files)}
        />
      </div>
      <div className='space-y-2'>
        <Label>🎨 Or choose a banner (used if no photo)</Label>
        <div className='grid grid-cols-4 gap-2 sm:grid-cols-6'>
          {defaultBanners.map((b) => (
            <button
              key={b.id}
              type='button'
              aria-label={b.label}
              title={b.label}
              onClick={() => setBanner(banner === b.url ? '' : b.url)}
              className={`overflow-hidden rounded-lg ring-offset-2 transition hover:scale-[1.03] ${banner === b.url ? 'ring-2 ring-primary' : ''}`}
            >
              <img
                src={b.url}
                alt={b.label}
                className='aspect-[4/3] w-full object-cover'
                loading='lazy'
              />
              <span className='block truncate px-1 py-0.5 text-[10px]'>
                {b.label}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className='flex gap-2'>
        <Button disabled={busy} onClick={submit}>
          {busy ? 'Saving…' : initial ? 'Save ad' : 'Post ad'}
        </Button>
        <Button variant='outline' disabled={busy} onClick={onDone}>
          Cancel
        </Button>
      </div>
      <p className='text-sm text-muted-foreground'>
        Your ad is public only after Abqi verifies you as a teacher.
      </p>
    </div>
  )
}

function ManageAds({ role }: { role: string }) {
  const [ads, setAds] = useState<TeacherAd[]>([])
  const [editing, setEditing] = useState<TeacherAd | 'new' | null>(null)
  const staff = role === 'admin' || role === 'owner'
  const reload = () => fetchManageableAds().then(setAds)
  useEffect(() => {
    reload()
  }, [])

  if (role !== 'teacher' && !staff) return null
  return (
    <section className='space-y-3'>
      <div className='flex items-center justify-between'>
        <h2 className='text-xl font-semibold'>
          {staff ? 'Moderate ads' : 'My ads'}
        </h2>
        {role === 'teacher' && !editing && (
          <Button onClick={() => setEditing('new')}>Post an ad</Button>
        )}
      </div>
      {editing && (
        <AdForm
          initial={editing === 'new' ? undefined : editing}
          onDone={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
      {ads.length === 0 && !editing && (
        <p className='text-muted-foreground'>
          {staff ? 'No ads yet.' : 'No ads yet. Post your first course ad.'}
        </p>
      )}
      <div className='space-y-2'>
        {ads.map((ad) => (
          <div
            key={ad.id}
            className='flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3'
          >
            <div className='min-w-0 flex-1'>
              <a href={`/ad/${ad.id}`} className='font-medium hover:underline'>
                {ad.title}
              </a>
              <p className='text-sm text-muted-foreground'>
                {ad.subject} · {price(ad)} · {ad.teacherName}
              </p>
            </div>
            <Badge variant={ad.status === 'active' ? 'secondary' : 'outline'}>
              {ad.status}
            </Badge>
            {role === 'teacher' && (
              <>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => setEditing(ad)}
                >
                  Edit
                </Button>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={async () => {
                    const { error } = await setAdStatus(
                      ad.id,
                      ad.status === 'active' ? 'paused' : 'active'
                    )
                    if (error) toast.error(error)
                    reload()
                  }}
                >
                  {ad.status === 'active' ? 'Pause' : 'Resume'}
                </Button>
              </>
            )}
            {staff && ad.status !== 'hidden' && (
              <Button
                size='sm'
                variant='outline'
                onClick={async () => {
                  const { error } = await setAdStatus(ad.id, 'hidden')
                  if (error) toast.error(error)
                  reload()
                }}
              >
                Hide
              </Button>
            )}
            {staff && ad.status === 'hidden' && (
              <Button
                size='sm'
                variant='outline'
                onClick={async () => {
                  const { error } = await setAdStatus(ad.id, 'active')
                  if (error) toast.error(error)
                  reload()
                }}
              >
                Unhide
              </Button>
            )}
            <Button
              size='sm'
              variant='destructive'
              onClick={async () => {
                if (!confirm('Delete this ad?')) return
                const { error } = await deleteAd(ad.id)
                if (error) toast.error(error)
                reload()
              }}
            >
              Delete
            </Button>
          </div>
        ))}
      </div>
    </section>
  )
}

export function AdsPage() {
  const role = useAuthStore((s) => s.auth.user?.role?.[0] ?? '')
  const [ads, setAds] = useState<TeacherAd[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState('')
  const [format, setFormat] = useState('')
  const [area, setArea] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [priceType, setPriceType] = useState('')

  useEffect(() => {
    fetchAds().then(({ ads: rows }) => {
      setAds(rows)
      setLoading(false)
    })
  }, [])

  const filtered = useMemo(
    () =>
      ads.filter((ad) => {
        const q = query.trim().toLowerCase()
        if (
          q &&
          !`${ad.title} ${ad.subject} ${ad.description} ${ad.teacherName}`
            .toLowerCase()
            .includes(q)
        )
          return false
        if (subject && ad.subject !== subject) return false
        if (format && ad.format !== format && ad.format !== 'both') return false
        if (area && ad.area !== area) return false
        if (maxPrice && ad.priceEtb > Number(maxPrice)) return false
        if (priceType && ad.priceType !== priceType) return false
        return true
      }),
    [ads, query, subject, format, area, maxPrice, priceType]
  )

  return (
    <main className='mx-auto w-full max-w-6xl space-y-6 p-4 pb-24 sm:p-6'>
      <header className='flex pop-in items-center justify-between gap-4 overflow-hidden rounded-2xl bg-tint-peach p-5 dark:bg-card'>
        <div className='space-y-1'>
          <h1 className='text-3xl font-bold'>Course ads</h1>
          <p className='text-muted-foreground'>
            Courses and study help posted by verified Abqi teachers.
          </p>
        </div>
        <img
          src={uiAds}
          alt=''
          aria-hidden
          loading='lazy'
          decoding='async'
          className='hidden w-44 shrink-0 rounded-xl object-cover shadow-soft sm:block'
        />
      </header>
      <div className='grid gap-2 sm:grid-cols-2 lg:grid-cols-6'>
        <label className='relative lg:col-span-2'>
          <Search className='absolute top-3 left-3 size-4 text-muted-foreground' />
          <Input
            className='pl-9'
            placeholder='Search courses, subjects, teachers…'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label='Subject'
          className='h-10 rounded-md border bg-background px-3'
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        >
          <option value=''>All subjects</option>
          {subjects.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label='Format'
          className='h-10 rounded-md border bg-background px-3'
          value={format}
          onChange={(e) => setFormat(e.target.value)}
        >
          <option value=''>Online or in person</option>
          <option value='online'>Online</option>
          <option value='in-person'>In person</option>
        </select>
        <select
          aria-label='Area'
          className='h-10 rounded-md border bg-background px-3'
          value={area}
          onChange={(e) => setArea(e.target.value)}
        >
          <option value=''>All areas</option>
          {areas.map((a) => (
            <option key={a}>{a}</option>
          ))}
          {customAreaOptions(ads.map((ad) => ad.area)).map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select
          aria-label='Price type'
          className='h-10 rounded-md border bg-background px-3'
          value={priceType}
          onChange={(e) => setPriceType(e.target.value)}
        >
          <option value=''>All price types</option>
          {priceTypes.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
        <Input
          type='number'
          min={0}
          placeholder='Max price ETB'
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
        />
      </div>
      {loading ? (
        <p className='text-muted-foreground'>Loading ads…</p>
      ) : filtered.length === 0 ? (
        <div className='rounded-xl border bg-card p-8 text-center'>
          <Megaphone className='mx-auto size-10 text-muted-foreground' />
          <p className='mt-2 font-medium'>No course ads yet</p>
          <p className='text-sm text-muted-foreground'>
            Verified teachers can post a course ad here. Or find a teacher
            directly.
          </p>
          <Button className='mt-4' asChild>
            <a href='/teachers'>Find teachers</a>
          </Button>
        </div>
      ) : (
        <div className='grid stagger-in gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          {filtered.map((ad) => (
            <AdCard key={ad.id} ad={ad} />
          ))}
        </div>
      )}
      <ManageAds role={role} />
    </main>
  )
}

export function AdDetailPage({ adId }: { adId: string }) {
  const authUser = useAuthStore((s) => s.auth.user)
  const role = authUser?.role?.[0] ?? ''
  const [ad, setAd] = useState<TeacherAd | null>(null)
  const [loading, setLoading] = useState(true)
  const [date, setDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return d.toISOString().slice(0, 10)
  })
  const [startTime, setStartTime] = useState('16:00')
  const [endTime, setEndTime] = useState('17:00')
  const [children, setChildren] = useState<Child[]>([])
  const [childId, setChildId] = useState('')
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [quantity, setQuantity] = useState(1)
  const [areaSelection, setAreaSelection] = useState<string>(areas[0])
  const [customAddress, setCustomAddress] = useState<CustomAddress>({
    ...emptyCustomAddress,
  })

  useEffect(() => {
    fetchAd(adId).then((row) => {
      setAd(row)
      if (row) {
        const initial = areaSelectionFor(row.area, null, areas[0])
        setAreaSelection(initial.selection)
        setCustomAddress(initial.custom)
      }
      setLoading(false)
    })
  }, [adId])
  useEffect(() => {
    if (role !== 'parent') return
    fetchMyChildren().then(({ children: rows }) => {
      setChildren(rows)
      setChildId(rows[0]?.id ?? '')
    })
  }, [role])

  if (loading)
    return (
      <main className='mx-auto max-w-4xl p-6 text-muted-foreground'>
        Loading ad…
      </main>
    )
  if (!ad)
    return (
      <main className='mx-auto max-w-4xl space-y-3 p-6'>
        <h1 className='text-2xl font-bold'>Ad not found</h1>
        <p className='text-muted-foreground'>
          This ad may be paused, removed, or the teacher is not verified yet.
        </p>
        <Button asChild>
          <a href='/ads'>Browse course ads</a>
        </Button>
      </main>
    )

  const canBook = role === 'learner' || role === 'parent'
  async function book() {
    if (!ad) return
    if (role === 'parent' && !childId)
      return toast.error('Add a child profile first, then book.')
    if (endTime <= startTime)
      return toast.error('End time must be after start time.')
    if (ad.format === 'in-person' && areaSelection === CUSTOM_AREA_VALUE) {
      const issue = validateCustomAddress(customAddress)
      if (issue) return toast.error(t(issue))
    }
    const child = children.find((c) => c.id === childId)
    setBusy(true)
    const { error } = await createBooking({
      childId: role === 'parent' ? childId : null,
      childName: child?.name ?? authUser?.name ?? 'Student',
      teacherId: ad.userId,
      teacherName: ad.teacherName,
      subject: ad.subject,
      date,
      time: `${startTime}–${endTime}`,
      format: ad.format === 'in-person' ? 'In person' : 'Online',
      area:
        ad.format === 'in-person'
          ? resolveAreaSelection(areaSelection, customAddress).area
          : 'Online',
      customAddress:
        ad.format === 'in-person'
          ? resolveAreaSelection(areaSelection, customAddress).customAddress
          : null,
      priceEtb: Math.round(ad.priceEtb * quantity),
      unitPriceEtb: ad.priceEtb,
      priceType: ad.priceType,
      priceQuantity: quantity,
      adId: ad.id,
      note: `From course ad: ${ad.title}`,
    })
    setBusy(false)
    if (error) return toast.error(error)
    toast.success('Request sent to the teacher')
    window.location.href = '/bookings'
  }

  return (
    <main className='mx-auto w-full max-w-5xl space-y-6 p-4 pb-24 sm:p-6'>
      <a href='/ads' className='text-sm text-primary underline'>
        ← All course ads
      </a>
      {ad.imageUrls.length > 0 && (
        <div className='grid gap-2 sm:grid-cols-2'>
          {ad.imageUrls.map((url) => (
            <img
              key={url}
              src={url}
              alt={ad.title}
              className='h-64 w-full rounded-xl object-cover'
            />
          ))}
        </div>
      )}
      <div className='grid gap-6 lg:grid-cols-[1fr_320px]'>
        <section className='space-y-3'>
          <p className='text-3xl font-bold text-primary'>{price(ad)}</p>
          <h1 className='text-3xl font-bold'>{ad.title}</h1>
          <p className='flex flex-wrap gap-2 text-sm text-muted-foreground'>
            <Badge variant='secondary'>{ad.subject}</Badge>
            {ad.level && <Badge variant='outline'>{ad.level}</Badge>}
            <span>{formatLabel[ad.format]}</span>
            {ad.area && <span>· {ad.area}</span>}
            <span>· {ad.durationMinutes} minutes</span>
          </p>
          <p className='flex items-center gap-2'>
            <Avatar>
              {ad.teacherAvatar ? (
                <AvatarImage src={ad.teacherAvatar} alt={ad.teacherName} />
              ) : null}
              <AvatarFallback>
                {ad.teacherName.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className='font-medium'>{ad.teacherName}</span>
            <ShieldCheck
              className='size-4 text-teal'
              aria-label='Verified teacher'
            />
          </p>
          <p className='whitespace-pre-wrap text-muted-foreground'>
            {ad.description || 'No description yet.'}
          </p>
        </section>
        <aside className='h-fit space-y-3 rounded-xl border bg-card p-4'>
          <h2 className='font-semibold'>Book this teacher</h2>
          {!authUser ? (
            <>
              <p className='text-sm text-muted-foreground'>
                Sign in as a student or parent to book.
              </p>
              <Button className='w-full' asChild>
                <a href='/sign-in'>Sign in</a>
              </Button>
            </>
          ) : canBook ? (
            <>
              {role === 'parent' && (
                <div className='space-y-1.5'>
                  <Label>Child</Label>
                  {children.length ? (
                    <select
                      className='h-10 w-full rounded-md border bg-background px-3'
                      value={childId}
                      onChange={(e) => setChildId(e.target.value)}
                    >
                      {children.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className='text-sm text-muted-foreground'>
                      <a href='/children' className='text-primary underline'>
                        Add a child
                      </a>{' '}
                      first.
                    </p>
                  )}
                </div>
              )}
              <div className='space-y-1.5'>
                <Label>Date</Label>
                <Input
                  type='date'
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className='grid grid-cols-2 gap-2'>
                <div className='space-y-1.5'>
                  <Label>Start</Label>
                  <Input
                    type='time'
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label>End</Label>
                  <Input
                    type='time'
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>
              {ad.format === 'in-person' && (
                <AreaPicker
                  label={t('phase2.area')}
                  selection={areaSelection}
                  onSelectionChange={setAreaSelection}
                  custom={customAddress}
                  onCustomChange={setCustomAddress}
                />
              )}
              <div className='space-y-1.5'>
                <Label>How many {priceUnit(ad.priceType, 2)}?</Label>
                <Input
                  type='number'
                  min={quantityStep(ad.priceType)}
                  max={quantityMax(ad.priceType)}
                  step={quantityStep(ad.priceType)}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(
                      Math.min(
                        quantityMax(ad.priceType),
                        Math.max(
                          quantityStep(ad.priceType),
                          Number(e.target.value) || quantityStep(ad.priceType)
                        )
                      )
                    )
                  }
                />
                <p className='font-semibold'>
                  Total to pay: ETB{' '}
                  {Math.round(ad.priceEtb * quantity).toLocaleString()}
                </p>
              </div>
              <Button className='w-full' disabled={busy} onClick={book}>
                {busy ? 'Sending…' : 'Request this lesson'}
              </Button>
              <p className='text-xs text-muted-foreground'>
                Teacher accepts first, then you pay. Payment is checked manually
                by Abqi.
              </p>
            </>
          ) : (
            <p className='text-sm text-muted-foreground'>
              Students and parents can book from this ad.
            </p>
          )}
          <Button className='w-full' variant='outline' asChild>
            <a href='tel:0995270894'>Call Abqi: 0995270894</a>
          </Button>
        </aside>
      </div>
    </main>
  )
}
