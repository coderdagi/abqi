import {
  ArrowRight,
  BadgeCheck,
  Ban,
  BookOpenCheck,
  CalendarCheck,
  GraduationCap,
  MessageSquareOff,
  Receipt,
  ShieldCheck,
  Sparkles,
  UsersRound,
  Video,
  type LucideIcon,
} from 'lucide-react'

export type SubjectCard = {
  name: string
  image: string
  teachers: number
  tint: string
}

export const subjectCards: SubjectCard[] = [
  {
    name: 'Mathematics',
    image: '/images/brand/subject-math.webp',
    teachers: 4,
    tint: 'bg-tint-lilac',
  },
  {
    name: 'Physics',
    image: '/images/brand/subject-physics.webp',
    teachers: 2,
    tint: 'bg-tint-sky',
  },
  {
    name: 'Chemistry',
    image: '/images/brand/subject-chemistry.webp',
    teachers: 1,
    tint: 'bg-tint-mint',
  },
  {
    name: 'Biology',
    image: '/images/brand/subject-biology.webp',
    teachers: 2,
    tint: 'bg-tint-butter',
  },
  {
    name: 'English',
    image: '/images/brand/subject-english.webp',
    teachers: 2,
    tint: 'bg-tint-peach',
  },
  {
    name: 'Guitar',
    image: '/images/brand/subject-guitar.webp',
    teachers: 1,
    tint: 'bg-tint-blush',
  },
  {
    name: 'Music theory',
    image: '/images/brand/subject-music.webp',
    teachers: 1,
    tint: 'bg-tint-lilac',
  },
  {
    name: 'Science & homework',
    image: '/images/brand/subject-science.webp',
    teachers: 3,
    tint: 'bg-tint-mint',
  },
]

export type FeaturedTeacher = {
  id: string
  name: string
  subject: string
  rating: number
  reviews: number
  priceEtb: number
  area: string
  photo: string
  format: string
  badge: string
}

export const featuredTeachers: FeaturedTeacher[] = [
  {
    id: 't1',
    name: 'Dawit Bekele',
    subject: 'Mathematics · Physics',
    rating: 4.9,
    reviews: 26,
    priceEtb: 450,
    area: 'Bole',
    photo: '/images/brand/tutor-2.webp',
    format: 'Online & in person',
    badge: 'Exam prep',
  },
  {
    id: 't2',
    name: 'Selamawit Girma',
    subject: 'English · Psychology',
    rating: 4.8,
    reviews: 19,
    priceEtb: 400,
    area: 'Kazanchis',
    photo: '/images/brand/tutor-1.webp',
    format: 'Online',
    badge: 'Conversation',
  },
  {
    id: 't4',
    name: 'Ruth Hailu',
    subject: 'Chemistry · Biology',
    rating: 4.9,
    reviews: 31,
    priceEtb: 550,
    area: 'Piassa',
    photo: '/images/brand/tutor-3.webp',
    format: 'Online & in person',
    badge: 'Lab notes',
  },
]

export const stats = [
  ['4.9', 'landing.stat.rating'],
  ['10+', 'landing.stat.teachers'],
  ['12h', 'landing.stat.receipt'],
  ['24h', 'landing.stat.reply'],
] as const

export const proofPoints = [
  {
    icon: ShieldCheck,
    titleKey: 'landing.proof.1_title',
    copyKey: 'landing.proof.1_copy',
    tint: 'bg-tint-mint text-success',
  },
  {
    icon: BadgeCheck,
    titleKey: 'landing.proof.2_title',
    copyKey: 'landing.proof.2_copy',
    tint: 'bg-tint-sky text-brand',
  },
  {
    icon: BookOpenCheck,
    titleKey: 'landing.proof.3_title',
    copyKey: 'landing.proof.3_copy',
    tint: 'bg-tint-butter text-warning',
  },
]

export const steps: {
  titleKey: string
  copyKey: string
  tint: string
  icon: LucideIcon
}[] = [
  {
    titleKey: 'landing.step.1_title',
    copyKey: 'landing.step.1_copy',
    tint: 'bg-tint-lilac',
    icon: Sparkles,
  },
  {
    titleKey: 'landing.step.2_title',
    copyKey: 'landing.step.2_copy',
    tint: 'bg-tint-peach',
    icon: Receipt,
  },
  {
    titleKey: 'landing.step.3_title',
    copyKey: 'landing.step.3_copy',
    tint: 'bg-tint-mint',
    icon: CalendarCheck,
  },
]

export const safetyRules: {
  icon: LucideIcon
  titleKey: string
  copyKey: string
}[] = [
  {
    icon: UsersRound,
    titleKey: 'landing.safety.1_title',
    copyKey: 'landing.safety.1_copy',
  },
  {
    icon: ShieldCheck,
    titleKey: 'landing.safety.2_title',
    copyKey: 'landing.safety.2_copy',
  },
  {
    icon: Video,
    titleKey: 'landing.safety.3_title',
    copyKey: 'landing.safety.3_copy',
  },
  {
    icon: MessageSquareOff,
    titleKey: 'landing.safety.4_title',
    copyKey: 'landing.safety.4_copy',
  },
  {
    icon: Ban,
    titleKey: 'landing.safety.5_title',
    copyKey: 'landing.safety.5_copy',
  },
]

export const roles = [
  {
    titleKey: 'landing.role.learners',
    icon: GraduationCap,
    tint: 'bg-tint-lilac text-brand',
    copyKey: 'landing.role.learners_copy',
  },
  {
    titleKey: 'landing.role.parents',
    icon: UsersRound,
    tint: 'bg-tint-peach text-on-tint',
    copyKey: 'landing.role.parents_copy',
  },
  {
    titleKey: 'landing.role.teachers',
    icon: BookOpenCheck,
    tint: 'bg-tint-mint text-success',
    copyKey: 'landing.role.teachers_copy',
  },
  {
    titleKey: 'landing.role.ops',
    icon: ShieldCheck,
    tint: 'bg-tint-sky text-brand',
    copyKey: 'landing.role.ops_copy',
  },
] as const

export const testimonials = [
  {
    quoteKey: 'landing.voice.1_quote',
    name: 'Hanna T.',
    roleKey: 'landing.voice.1_role',
    initials: 'HT',
    tint: 'bg-tint-lilac text-brand',
  },
  {
    quoteKey: 'landing.voice.2_quote',
    name: 'Nahom A.',
    roleKey: 'landing.voice.2_role',
    initials: 'NA',
    tint: 'bg-tint-mint text-success',
  },
  {
    quoteKey: 'landing.voice.3_quote',
    name: 'Selamawit G.',
    roleKey: 'landing.voice.3_role',
    initials: 'SG',
    tint: 'bg-tint-peach text-on-tint',
  },
]

export const faqs = [
  {
    q: 'Is Abki free to browse?',
    a: 'Yes. Searching, comparing teachers and reading reviews is free. You only pay for the lesson you book, at the price shown on the teacher card.',
  },
  {
    q: 'How does the payment check work?',
    a: 'Pay with Telebirr or CBE Birr, upload the receipt number, and an admin compares it with the account statement within 12 hours. A screenshot alone is never accepted as proof.',
  },
  {
    q: 'Are lessons online, in person, or both?',
    a: 'Both. Every teacher card shows their format. Online lessons run on Zoom or Meet from the class link; in-person lessons show the agreed area in Addis Ababa.',
  },
  {
    q: 'What if I don’t know which teacher to choose?',
    a: 'Post a learning request instead: write what you want to learn — “a vocal teacher”, “grade 11 mechanics”, “guitar for my 10-year-old” — and verified teachers who teach it approach you with a price, a first slot and their plan. You compare the approaches and accept one. Posting is free and most learners get their first approach within 24 hours.',
  },
  {
    q: 'What happens if a teacher declines?',
    a: 'You are notified straight away and can pick another teacher from your shortlist. No payment is taken for a request that was never accepted.',
  },
  {
    q: 'How are teachers verified?',
    a: 'Each applicant passes an ID review and a subject exam with a 70% pass mark. The badge on the card means both checks are complete.',
  },
  {
    q: 'Can I get a refund?',
    a: 'Yes — if a lesson is cancelled before it starts, or a teacher does not join, the refund is processed to the original payment method and tracked in your payments page.',
  },
]

export const footerColumns = [
  {
    titleKey: 'landing.footer.product',
    links: [
      { labelKey: 'landing.footer.find_teachers', to: '/teachers' as const },
      { labelKey: 'landing.footer.requests', to: '/needs' as const },
      { labelKey: 'landing.footer.signin', to: '/sign-in' as const },
      { labelKey: 'landing.footer.teach', to: '/sign-up' as const },
    ],
  },
  {
    titleKey: 'landing.footer.help',
    links: [
      { labelKey: 'landing.footer.help_center', to: '/help-center' as const },
      { labelKey: 'landing.footer.report', to: '/help-center' as const },
    ],
  },
] as const

export const CTA_HREF = {
  to: '/teachers' as const,
  icon: ArrowRight,
}

/* ------------------------------------------------------------------ */
/* Localisation maps                                                  */
/* ------------------------------------------------------------------ */

export type Translate = (
  key: string,
  vars?: Record<string, string | number>
) => string

/** Canonical English values stay in the data; the label is localised. */
export const SUBJECT_KEYS: Record<string, string> = {
  Mathematics: 'landing.subjects_math',
  Physics: 'landing.subjects_physics',
  Chemistry: 'landing.subjects_chemistry',
  Biology: 'landing.subjects_biology',
  English: 'landing.subjects_english',
  Guitar: 'landing.subjects_guitar',
  'Music theory': 'landing.subjects_music',
  'Science & homework': 'landing.subjects_science',
  'Homework help': 'landing.subjects_homework',
  Psychology: 'landing.subjects_psychology',
  'Exam prep': 'landing.subjects_exam',
  'Online & in person': 'landing.format_both',
  'Addii Abaabaa': 'landing.city_addis',
  'Addis Ababa': 'landing.city_addis',
}

export const FORMAT_KEYS: Record<string, string> = {
  'Online & in person': 'landing.format_both',
  Online: 'landing.format_online',
}

export const BADGE_KEYS: Record<string, string> = {
  'Exam prep': 'landing.badge_exam',
  Conversation: 'landing.badge_conversation',
  'Lab notes': 'landing.badge_lab',
}

export const AREA_KEYS: Record<string, string> = {
  Bole: 'landing.area_bole',
  Kazanchis: 'landing.area_kazanchis',
  Piassa: 'landing.area_piassa',
}

function lookup(map: Record<string, string>, value: string, t: Translate) {
  const key = map[value]
  return key ? t(key) : value
}

export function subjectLabel(name: string, t: Translate) {
  return name
    .split(' · ')
    .map((part) => lookup(SUBJECT_KEYS, part.trim(), t))
    .join(' · ')
}

export function formatLabel(format: string, t: Translate) {
  return lookup(FORMAT_KEYS, format, t)
}

export function badgeLabel(badge: string, t: Translate) {
  return lookup(BADGE_KEYS, badge, t)
}

export function areaLabel(area: string, t: Translate) {
  return lookup(AREA_KEYS, area, t)
}
