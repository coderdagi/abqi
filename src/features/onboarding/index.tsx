import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  FileText,
  GraduationCap,
  IdCard,
  Star,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { PageHero } from '@/components/dashboard/page-hero'

const STEPS = [
  { key: 'account', label: 'Account', icon: GraduationCap },
  { key: 'application', label: 'Application', icon: FileText },
  { key: 'credentials', label: 'ID & credentials', icon: IdCard },
  { key: 'exam', label: 'Subject exam', icon: ClipboardList },
  { key: 'review', label: 'Admin review', icon: BadgeCheck },
  { key: 'price', label: 'Price & availability', icon: CalendarPlus },
] as const

const SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemology',
  'Biology',
  'English',
  'Guitar',
  'Music theory',
  'Homework help',
].map((s) => (s === 'Chemology' ? 'Chemistry' : s))

const AREAS = [
  'Bole',
  'Piassa',
  'Kazanchis',
  'Megenagna',
  'Sarbet',
  'Gerji',
  'Online',
]

const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

type Question = {
  q: string
  options: string[]
  answer: number
}

const EXAM: Question[] = [
  {
    q: 'What is 15% of 240?',
    options: ['24', '36', '48', '60'],
    answer: 1,
  },
  {
    q: 'Which sentence uses the correct past tense?',
    options: [
      'She go to school yesterday.',
      'She went to school yesterday.',
      'She gone to school yesterday.',
      'She going to school yesterday.',
    ],
    answer: 1,
  },
  {
    q: 'What is the chemical symbol for water?',
    options: ['CO₂', 'O₂', 'H₂O', 'NaCl'],
    answer: 2,
  },
  {
    q: 'A triangle’s angles always add up to…',
    options: ['90°', '180°', '270°', '360°'],
    answer: 1,
  },
  {
    q: 'Which planet is known as the Red Planet?',
    options: ['Venus', 'Jupiter', 'Mars', 'Saturn'],
    answer: 2,
  },
  {
    q: 'What is the capital of Ethiopia?',
    options: ['Dire Dawa', 'Bahir Dar', 'Adama', 'Addis Ababa'],
    answer: 3,
  },
]

function formatRetryDate(days: number) {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

type Slot = { id: string; day: string; start: string; end: string }

export function OnboardingPage() {
  const [step, setStep] = useState(0)

  // Account
  const [name, setName] = useState('Dawit Tesfaye')
  const [phone, setPhone] = useState('+251 91 234 5678')
  const [email, setEmail] = useState('teacher@abqi.com')

  // Application
  const [bio, setBio] = useState('')
  const [pickedSubjects, setPickedSubjects] = useState<string[]>([
    'Mathematics',
  ])
  const [area, setArea] = useState('Bole')
  const [formats, setFormats] = useState<string[]>(['online'])
  const [price, setPrice] = useState('600')

  // Credentials
  const [idFile, setIdFile] = useState<string | null>(null)
  const [credFile, setCredFile] = useState<string | null>(null)

  // Exam
  const [answers, setAnswers] = useState<number[]>(Array(EXAM.length).fill(-1))
  const [examSubmitted, setExamSubmitted] = useState(false)

  // Availability
  const [day, setDay] = useState('Monday')
  const [start, setStart] = useState('16:00')
  const [end, setEnd] = useState('17:30')
  const [slots, setSlots] = useState<Slot[]>([])

  const score = useMemo(() => {
    const correct = answers.reduce(
      (acc, a, i) => acc + (a === EXAM[i]?.answer ? 1 : 0),
      0
    )
    return Math.round((correct / EXAM.length) * 100)
  }, [answers])

  const passed = examSubmitted && score >= 70

  const checklist = [
    { label: 'Account details', done: Boolean(name && email && phone) },
    {
      label: 'Application form',
      done: bio.length >= 20 && pickedSubjects.length > 0 && formats.length > 0,
    },
    { label: 'ID document & credential', done: Boolean(idFile && credFile) },
    {
      label: 'Subject exam',
      done: examSubmitted,
      hint: examSubmitted
        ? passed
          ? `${score}% · passed`
          : `${score}% · below pass mark`
        : undefined,
    },
    { label: 'Admin review', done: passed },
    {
      label: 'Price & availability',
      done: Boolean(price) && slots.length > 0,
    },
  ]

  const status = !examSubmitted ? 'Draft' : passed ? 'Submitted' : 'Rejected'

  function handleFile(
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (v: string | null) => void
  ) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File must be 5 MB or smaller')
      return
    }
    setter(file.name)
    toast.success(`${file.name} attached (preview)`)
  }

  function toggleSubject(s: string) {
    setPickedSubjects((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    )
  }

  function toggleFormat(f: string) {
    setFormats((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
    )
  }

  function addSlot() {
    if (end <= start) {
      toast.error('End time must be after start time')
      return
    }
    setSlots((prev) => [...prev, { id: `${Date.now()}`, day, start, end }])
    toast.success('Time slot added (preview)')
  }

  function submitApplication() {
    if (!idFile || !credFile) {
      toast.error('Attach your ID document and credential first')
      setStep(2)
      return
    }
    if (!examSubmitted) {
      toast.error('Take the subject exam first')
      setStep(3)
      return
    }
    if (!passed) {
      toast.error(`Exam below the 70% pass mark — retry ${formatRetryDate(30)}`)
      setStep(3)
      return
    }
    if (!slots.length) {
      toast.error('Add at least one availability slot')
      setStep(5)
      return
    }
    toast.success(
      'Application submitted — admin review within 3 days (preview)'
    )
    setStep(4)
  }

  return (
    <>
      <PageHero art='teaching'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Teach on Abqi · business rule R01
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          Teacher onboarding
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Application, ID review and subject exam — pass mark 70%, retry after
          30 days.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {/* Status overview */}
        <Card>
          <CardHeader className='pb-3'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
              <CardTitle className='text-base'>Application status</CardTitle>
              <span
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold',
                  status === 'Draft' && 'bg-muted text-muted-foreground',
                  status === 'Submitted' && 'bg-tint-mint text-success',
                  status === 'Rejected' && 'bg-tint-butter text-warning'
                )}
              >
                {status}
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <ul className='grid gap-2 sm:grid-cols-2 lg:grid-cols-3'>
              {checklist.map((item) => (
                <li
                  key={item.label}
                  className='flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm'
                >
                  {item.done ? (
                    <CheckCircle2 className='size-4 shrink-0 text-success' />
                  ) : (
                    <XCircle className='size-4 shrink-0 text-muted-foreground' />
                  )}
                  <span className='flex-1'>{item.label}</span>
                  {item.hint && (
                    <span className='text-xs text-muted-foreground'>
                      {item.hint}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {!passed && examSubmitted && (
              <p className='mt-3 rounded-xl bg-tint-butter px-3 py-2 text-sm text-warning'>
                Below the pass mark — retry available after 30 days (
                {formatRetryDate(30)}).
              </p>
            )}
          </CardContent>
        </Card>

        {/* Step indicator */}
        <div
          className='flex gap-2 overflow-x-auto pb-1'
          role='list'
          aria-label='Onboarding steps'
        >
          {STEPS.map((s, i) => (
            <button
              key={s.key}
              type='button'
              role='listitem'
              onClick={() => setStep(i)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                i === step
                  ? 'border-primary bg-primary text-primary-foreground'
                  : i < step
                    ? 'border-teal/20 bg-teal/5 text-teal'
                    : 'border-border bg-background text-muted-foreground'
              )}
            >
              <span className='grid size-5 place-items-center rounded-full bg-background/20 text-[10px] font-bold'>
                {i < step ? <CheckCircle2 className='size-3' /> : i + 1}
              </span>
              {s.label}
            </button>
          ))}
        </div>

        {/* Step content */}
        <Card>
          <CardHeader>
            <CardTitle className='flex items-center gap-2 text-base'>
              {(() => {
                const Icon = STEPS[step]?.icon
                return Icon ? <Icon className='size-4 text-teal' /> : null
              })()}
              {STEPS[step]?.label}
            </CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            {step === 0 && (
              <div className='grid gap-4 sm:grid-cols-2'>
                <div className='space-y-1.5'>
                  <Label htmlFor='ob-name'>Full name</Label>
                  <Input
                    id='ob-name'
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='ob-phone'>Phone</Label>
                  <Input
                    id='ob-phone'
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className='space-y-1.5 sm:col-span-2'>
                  <Label htmlFor='ob-email'>Email</Label>
                  <Input
                    id='ob-email'
                    type='email'
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <p className='text-xs text-muted-foreground'>
                    Prefilled from your Abqi account.
                  </p>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className='space-y-4'>
                <div className='space-y-1.5'>
                  <Label htmlFor='ob-bio'>
                    Bio — how do you teach? (min 20 chars)
                  </Label>
                  <Textarea
                    id='ob-bio'
                    rows={4}
                    placeholder='I have taught Grade 8–12 mathematics for six years…'
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                  />
                  <p className='text-xs text-muted-foreground'>
                    {bio.length} characters
                  </p>
                </div>
                <div className='space-y-2'>
                  <Label>Subjects</Label>
                  <div className='flex flex-wrap gap-2'>
                    {SUBJECTS.map((s) => (
                      <label
                        key={s}
                        className={cn(
                          'flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm',
                          pickedSubjects.includes(s)
                            ? 'border-teal/20 bg-teal/5 text-teal'
                            : 'border-border text-muted-foreground'
                        )}
                      >
                        <Checkbox
                          checked={pickedSubjects.includes(s)}
                          onCheckedChange={() => toggleSubject(s)}
                        />
                        {s}
                      </label>
                    ))}
                  </div>
                </div>
                <div className='grid gap-4 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label>Area</Label>
                    <Select value={area} onValueChange={setArea}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AREAS.map((a) => (
                          <SelectItem key={a} value={a}>
                            {a}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='ob-price'>Price per lesson (ETB)</Label>
                    <Input
                      id='ob-price'
                      type='number'
                      min={100}
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                    />
                  </div>
                </div>
                <div className='space-y-2'>
                  <Label>Formats</Label>
                  <div className='flex flex-wrap gap-2'>
                    {['online', 'in-person'].map((f) => (
                      <label
                        key={f}
                        className={cn(
                          'flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm capitalize',
                          formats.includes(f)
                            ? 'border-teal/20 bg-teal/5 text-teal'
                            : 'border-border text-muted-foreground'
                        )}
                      >
                        <Checkbox
                          checked={formats.includes(f)}
                          onCheckedChange={() => toggleFormat(f)}
                        />
                        {f}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className='grid gap-4 sm:grid-cols-2'>
                {[
                  {
                    label: 'ID document',
                    value: idFile,
                    set: setIdFile,
                    hint: 'Passport or kebele ID · PDF or image · max 5 MB',
                  },
                  {
                    label: 'Credential',
                    value: credFile,
                    set: setCredFile,
                    hint: 'Degree, certificate or licence · max 5 MB',
                  },
                ].map((f) => (
                  <label
                    key={f.label}
                    className={cn(
                      'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors',
                      f.value
                        ? 'border-teal/20 bg-teal/5'
                        : 'border-border hover:border-teal/40 hover:bg-teal/5'
                    )}
                  >
                    <input
                      type='file'
                      accept='.pdf,image/*'
                      className='sr-only'
                      onChange={(e) => handleFile(e, f.set)}
                    />
                    {f.value ? (
                      <CheckCircle2 className='size-6 text-success' />
                    ) : (
                      <FileText className='size-6 text-teal' />
                    )}
                    <span className='text-sm font-medium'>{f.label}</span>
                    <span className='text-xs text-muted-foreground'>
                      {f.value ?? f.hint}
                    </span>
                  </label>
                ))}
              </div>
            )}

            {step === 3 && (
              <div className='space-y-4'>
                {!examSubmitted ? (
                  <>
                    <div className='flex items-center justify-between text-sm text-muted-foreground'>
                      <span>
                        Question {answers.findIndex((a) => a === -1) + 1} of{' '}
                        {EXAM.length}
                      </span>
                      <span>Pass mark 70%</span>
                    </div>
                    <div className='h-2 overflow-hidden rounded-full bg-muted'>
                      <div
                        className='h-full rounded-full bg-primary transition-all'
                        style={{
                          width: `${(answers.filter((a) => a !== -1).length / EXAM.length) * 100}%`,
                        }}
                      />
                    </div>
                    {EXAM.map((q, qi) => {
                      const answered = answers[qi] !== -1
                      const isCurrent =
                        answers.findIndex((a) => a === -1) === qi ||
                        (answers.every((a) => a !== -1) && qi === 0)
                      if (!answered && !isCurrent) return null
                      return (
                        <div
                          key={qi}
                          className='rounded-2xl border border-border p-4'
                        >
                          <p className='text-sm font-medium'>
                            {qi + 1}. {q.q}
                          </p>
                          <div className='mt-3 grid gap-2'>
                            {q.options.map((opt, oi) => (
                              <button
                                key={opt}
                                type='button'
                                onClick={() =>
                                  setAnswers((prev) => {
                                    const next = [...prev]
                                    next[qi] = oi
                                    return next
                                  })
                                }
                                className={cn(
                                  'rounded-xl border px-3 py-2 text-start text-sm transition-colors',
                                  answers[qi] === oi
                                    ? 'border-primary bg-primary/10 text-primary'
                                    : 'border-border hover:bg-muted/40'
                                )}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                    })}
                    <Button
                      disabled={answers.some((a) => a === -1)}
                      onClick={() => {
                        setExamSubmitted(true)
                        toast.success(
                          score >= 70
                            ? `Exam passed with ${score}% (preview)`
                            : `Exam scored ${score}% — below the pass mark (preview)`
                        )
                      }}
                    >
                      Submit exam
                    </Button>
                  </>
                ) : (
                  <div
                    className={cn(
                      'rounded-2xl p-6 text-center',
                      passed ? 'bg-tint-mint' : 'bg-tint-butter'
                    )}
                  >
                    {passed ? (
                      <CheckCircle2 className='mx-auto size-8 text-success' />
                    ) : (
                      <XCircle className='mx-auto size-8 text-warning' />
                    )}
                    <p
                      className={cn(
                        'mt-3 text-lg font-semibold',
                        passed ? 'text-success' : 'text-warning'
                      )}
                    >
                      {passed
                        ? `Passed — ${score}% · sent to admin review`
                        : `Below the pass mark — ${score}%`}
                    </p>
                    <p className='mt-1 text-sm text-muted-foreground'>
                      {passed
                        ? 'An admin verifies your ID and credentials within 3 days.'
                        : `Retry available after 30 days (${formatRetryDate(30)}). We’ll email the topics to review.`}
                    </p>
                    <Button
                      variant='outline'
                      className='mt-4'
                      onClick={() => {
                        setExamSubmitted(false)
                        setAnswers(Array(EXAM.length).fill(-1))
                      }}
                    >
                      {passed ? 'Retake (demo)' : 'Prepare & retry later'}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {step === 4 && (
              <div className='space-y-3 text-sm'>
                <p className='text-muted-foreground'>
                  {passed
                    ? 'Your application is with the Abqi review team. You will get a notification as soon as the review finishes — usually within 3 working days.'
                    : 'Complete the exam to send your application to admin review.'}
                </p>
                <ul className='grid gap-2 sm:grid-cols-2'>
                  {[
                    ['ID uploaded (preview)', Boolean(idFile)],
                    ['Credential uploaded (preview)', Boolean(credFile)],
                    ['Exam passed (preview)', passed],
                    ['Profile published', passed && slots.length > 0],
                  ].map(([label, ok]) => (
                    <li
                      key={String(label)}
                      className='flex items-center gap-2 rounded-xl border border-border px-3 py-2'
                    >
                      {ok ? (
                        <CheckCircle2 className='size-4 text-success' />
                      ) : (
                        <Star className='size-4 text-muted-foreground' />
                      )}
                      {label}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {step === 5 && (
              <div className='space-y-4'>
                <div className='grid gap-3 sm:grid-cols-4'>
                  <div className='space-y-1.5'>
                    <Label>Weekday</Label>
                    <Select value={day} onValueChange={setDay}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {DAYS.map((d) => (
                          <SelectItem key={d} value={d}>
                            {d}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='ob-start'>Start</Label>
                    <Input
                      id='ob-start'
                      type='time'
                      value={start}
                      onChange={(e) => setStart(e.target.value)}
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='ob-end'>End</Label>
                    <Input
                      id='ob-end'
                      type='time'
                      value={end}
                      onChange={(e) => setEnd(e.target.value)}
                    />
                  </div>
                  <div className='flex items-end'>
                    <Button className='w-full' onClick={addSlot}>
                      Add slot
                    </Button>
                  </div>
                </div>
                <div className='flex flex-wrap gap-2'>
                  {slots.length === 0 && (
                    <p className='text-sm text-muted-foreground'>
                      No slots yet — learners can only book times you add here.
                    </p>
                  )}
                  {slots.map((s) => (
                    <span
                      key={s.id}
                      className='inline-flex items-center gap-2 rounded-full border border-teal/20 bg-teal/5 px-3 py-1.5 text-sm text-teal'
                    >
                      {s.day} {s.start}–{s.end}
                      <button
                        type='button'
                        aria-label='Remove slot'
                        onClick={() =>
                          setSlots((prev) => prev.filter((x) => x.id !== s.id))
                        }
                        className='hover:text-destructive'
                      >
                        <XCircle className='size-3.5' />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Navigation */}
        <div className='flex items-center justify-between gap-3'>
          <Button
            variant='outline'
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className='me-2 size-4' /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button
              onClick={() => {
                if (step === 2 && (!idFile || !credFile)) {
                  toast.error('Attach both files to continue')
                  return
                }
                setStep((s) => s + 1)
              }}
            >
              Next <ArrowRight className='ms-2 size-4' />
            </Button>
          ) : (
            <Button onClick={submitApplication}>
              Submit application <BadgeCheck className='ms-2 size-4' />
            </Button>
          )}
        </div>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>
    </>
  )
}
