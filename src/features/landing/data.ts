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
  ['4.9', 'Average lesson rating'],
  ['10+', 'Verified teachers'],
  ['12h', 'Receipt check target'],
  ['24h', 'Teacher reply window'],
] as const

export const proofPoints = [
  {
    icon: ShieldCheck,
    title: 'Tested teachers',
    copy: 'Every teacher passes an ID check and a subject exam before their first booking.',
    tint: 'bg-tint-mint text-success',
  },
  {
    icon: BadgeCheck,
    title: 'Payments checked by hand',
    copy: 'Transfer, upload the receipt, and an admin compares it with the account statement.',
    tint: 'bg-tint-sky text-brand',
  },
  {
    icon: BookOpenCheck,
    title: 'Progress you can see',
    copy: 'Attendance, notes, homework and ratings land on the profile after each lesson.',
    tint: 'bg-tint-butter text-warning',
  },
]

export const steps: {
  title: string
  copy: string
  tint: string
  icon: LucideIcon
}[] = [
  {
    title: 'Find a teacher',
    copy: 'Filter by subject, area, online or in person, and price until the right match appears.',
    tint: 'bg-tint-lilac',
    icon: Sparkles,
  },
  {
    title: 'Book & pay',
    copy: 'The teacher answers within 24 hours. Pay within 24 hours — the receipt is checked within 12.',
    tint: 'bg-tint-peach',
    icon: Receipt,
  },
  {
    title: 'Learn safely',
    copy: 'The class link appears after confirmation. Notes and a worksheet follow every lesson.',
    tint: 'bg-tint-mint',
    icon: CalendarCheck,
  },
]

export const safetyRules: { icon: LucideIcon; title: string; copy: string }[] =
  [
    {
      icon: UsersRound,
      title: 'Parent consent for children',
      copy: 'A parent approves the account and every booking for under-18 learners.',
    },
    {
      icon: ShieldCheck,
      title: 'An adult nearby',
      copy: 'For in-person lessons with children, an adult stays in the house or nearby.',
    },
    {
      icon: Video,
      title: 'No recording without consent',
      copy: 'No lesson is recorded unless everyone in the room agrees first.',
    },
    {
      icon: MessageSquareOff,
      title: 'No public chat',
      copy: 'Conversations stay private between learner, teacher and parent.',
    },
    {
      icon: Ban,
      title: 'No ads, ever',
      copy: 'Abki shows no ads — families browse and book in peace.',
    },
  ]

export const roles = [
  {
    title: 'Learners',
    icon: GraduationCap,
    tint: 'bg-tint-lilac text-brand',
    copy: 'Book lessons, join class from one tap, keep notes and homework in one place.',
  },
  {
    title: 'Parents',
    icon: UsersRound,
    tint: 'bg-tint-peach text-on-tint',
    copy: 'Children accounts, consent, payments, attendance and every class link.',
  },
  {
    title: 'Teachers',
    icon: BookOpenCheck,
    tint: 'bg-tint-mint text-success',
    copy: 'Requests, weekly schedule, materials, earnings and payouts in one dashboard.',
  },
  {
    title: 'Operations',
    icon: ShieldCheck,
    tint: 'bg-tint-sky text-brand',
    copy: 'Teacher verification, receipt checks, ride claims, reports and audit trail.',
  },
] as const

export const testimonials = [
  {
    quote:
      'I found a maths teacher in Bole in one evening. The receipt was checked the next morning and the class link arrived before school.',
    name: 'Hanna T.',
    role: 'Parent of a Grade 8 learner',
    initials: 'HT',
    tint: 'bg-tint-lilac text-brand',
  },
  {
    quote:
      'The teacher answered my request in 40 minutes. Notes and the worksheet were in my documents after the lesson — no chasing.',
    name: 'Nahom A.',
    role: 'Grade 11 learner',
    initials: 'NA',
    tint: 'bg-tint-mint text-success',
  },
  {
    quote:
      'As a tutor I see the request, the payment status and my week in one place. Payouts land on time and the fees are clear.',
    name: 'Selamawit G.',
    role: 'English & psychology tutor',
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
    title: 'Product',
    links: [
      { label: 'Find teachers', to: '/teachers' as const },
      { label: 'Learning requests', to: '/needs' as const },
      { label: 'Sign in', to: '/sign-in' as const },
      { label: 'Teach on Abki', to: '/sign-up' as const },
    ],
  },
  {
    title: 'Help',
    links: [
      { label: 'Help center', to: '/help-center' as const },
      { label: 'Report a problem', to: '/help-center' as const },
    ],
  },
] as const

export const CTA_HREF = {
  to: '/teachers' as const,
  icon: ArrowRight,
}
