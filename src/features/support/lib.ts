import {
  BookOpenCheck,
  CalendarClock,
  GraduationCap,
  HelpCircle,
  Lightbulb,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { SupportKind, SupportRoom } from '@/stores/support-store'

export const KIND_META: Record<
  SupportKind,
  { label: string; icon: LucideIcon; tint: string; hint: string }
> = {
  question: {
    label: 'Question',
    icon: HelpCircle,
    tint: 'bg-tint-lilac text-brand',
    hint: 'Ask the people who just sat the same exam.',
  },
  buddy: {
    label: 'Study buddy',
    icon: Users,
    tint: 'bg-tint-mint text-success',
    hint: 'Find one person to revise with, online or nearby.',
  },
  tip: {
    label: 'Tip that worked',
    icon: Lightbulb,
    tint: 'bg-tint-butter text-warning',
    hint: 'Share the trick that finally made it click.',
  },
  cover: {
    label: 'Cover needed',
    icon: CalendarClock,
    tint: 'bg-tint-peach text-on-tint',
    hint: 'Hand a lesson to a verified colleague.',
  },
  mentor: {
    label: 'Mentoring',
    icon: GraduationCap,
    tint: 'bg-tint-sky text-brand',
    hint: 'Offer or ask for guidance from an experienced teacher.',
  },
  resource: {
    label: 'Resource share',
    icon: BookOpenCheck,
    tint: 'bg-tint-blush text-on-tint',
    hint: 'Templates, rubrics and worksheets that save hours.',
  },
}

// One source of truth: the store needs the same mapping to reject a kind that
// does not belong to a room, so it lives there and is re-exported here.
export { ROOM_KINDS } from '@/stores/support-store'

export const ROOM_META: Record<
  SupportRoom,
  {
    label: string
    title: string
    description: string
    eyebrow: string
    art: 'learning' | 'teaching'
  }
> = {
  students: {
    label: 'Students helping students',
    eyebrow: 'Study circle',
    title: 'Learn from someone who sat the same exam',
    description:
      'Ask a question, find a study buddy or share the trick that made a topic click. Answers come from other learners and from your parent account — never from strangers, and contact details stay off the board.',
    art: 'learning',
  },
  teachers: {
    label: 'Teachers supporting teachers',
    eyebrow: 'Teacher lounge',
    title: 'Cover, mentoring and the tricks that save hours',
    description:
      'Hand a lesson to a verified colleague when life happens, ask how someone else handles a hard class, share the worksheet that works, or offer mentoring to a new teacher.',
    art: 'teaching',
  },
}

export const STAGE_OPTIONS: Record<SupportRoom, string[]> = {
  students: [
    'Grade 6',
    'Grade 7',
    'Grade 8',
    'Grade 9',
    'Grade 10',
    'Grade 11',
    'Grade 12',
    'University',
    'All levels',
  ],
  teachers: ['Grades 1–6', 'Grades 6–9', 'Grades 9–12', 'All ages'],
}

export const RULES: Record<SupportRoom, string[]> = {
  students: [
    'Never post your phone number, address, school name or a photo of yourself.',
    'Learners under 18 get help with a parent attached to the account.',
    'Teachers cannot answer in the students room — that is what the request board is for.',
    'Report anything that feels wrong; ops read every report within the day.',
  ],
  teachers: [
    'Cover requests must carry the date, the area and the lesson plan.',
    'Never move a learner’s payment off-platform — use the booking flow.',
    'Mentoring is free for new teachers in their first 90 days.',
    'Share only resources you have the right to share.',
  ],
}

/** Replies that fit each kind, offered as one-tap composer shortcuts. */
export const QUICK_REPLIES: Record<SupportKind, string[]> = {
  question: [
    'This is what worked for me…',
    'Here is a way to remember it…',
    'Ask your teacher about this past-paper question…',
  ],
  buddy: [
    'I would like to join — which time works?',
    'I can bring the past papers from last year.',
    'I am in the same grade and free at that time.',
  ],
  tip: [
    'This worked for me too — thank you for posting it.',
    'I tried it and it helped with one change…',
  ],
  cover: [
    'I can cover this lesson — send me your notes.',
    'I am free at that time and teach the same topic.',
  ],
  mentor: [
    'I would like mentoring — where do we start?',
    'I can offer mentoring in return on exam pacing.',
  ],
  resource: [
    'Yes please — could you share the file?',
    'I have a version of this that I can add.',
  ],
}
