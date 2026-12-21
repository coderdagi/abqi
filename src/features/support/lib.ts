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
  { labelKey: string; icon: LucideIcon; tint: string; hintKey: string }
> = {
  question: {
    labelKey: 'support.kind.question',
    icon: HelpCircle,
    tint: 'bg-tint-lilac text-brand',
    hintKey: 'support.kind_hint.question',
  },
  buddy: {
    labelKey: 'support.kind.buddy',
    icon: Users,
    tint: 'bg-tint-mint text-success',
    hintKey: 'support.kind_hint.buddy',
  },
  tip: {
    labelKey: 'support.kind.tip',
    icon: Lightbulb,
    tint: 'bg-tint-butter text-warning',
    hintKey: 'support.kind_hint.tip',
  },
  cover: {
    labelKey: 'support.kind.cover',
    icon: CalendarClock,
    tint: 'bg-tint-peach text-on-tint',
    hintKey: 'support.kind_hint.cover',
  },
  mentor: {
    labelKey: 'support.kind.mentor',
    icon: GraduationCap,
    tint: 'bg-tint-sky text-brand',
    hintKey: 'support.kind_hint.mentor',
  },
  resource: {
    labelKey: 'support.kind.resource',
    icon: BookOpenCheck,
    tint: 'bg-tint-blush text-on-tint',
    hintKey: 'support.kind_hint.resource',
  },
}

// One source of truth: the store needs the same mapping to reject a kind that
// does not belong to a room, so it lives there and is re-exported here.
export { ROOM_KINDS } from '@/stores/support-store'

export const ROOM_META: Record<
  SupportRoom,
  {
    labelKey: string
    titleKey: string
    descriptionKey: string
    eyebrowKey: string
    art: 'learning' | 'teaching'
  }
> = {
  students: {
    labelKey: 'support.label.students',
    eyebrowKey: 'support.eyebrow.students',
    titleKey: 'support.title.students',
    descriptionKey: 'support.desc.students',
    art: 'learning',
  },
  teachers: {
    labelKey: 'support.label.teachers',
    eyebrowKey: 'support.eyebrow.teachers',
    titleKey: 'support.title.teachers',
    descriptionKey: 'support.desc.teachers',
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

export type Translate = (
  key: string,
  vars?: Record<string, string | number>
) => string

/** Canonical English stage values stay in the data; only the label is localised. */
export const STAGE_KEYS: Record<string, string> = {
  'Grade 6': 'stage.grade6',
  'Grade 7': 'stage.grade7',
  'Grade 8': 'stage.grade8',
  'Grade 9': 'stage.grade9',
  'Grade 10': 'stage.grade10',
  'Grade 11': 'stage.grade11',
  'Grade 12': 'stage.grade12',
  University: 'stage.university',
  'All levels': 'stage.all_levels',
  'Grades 1–6': 'stage.grades_1_6',
  'Grades 6–9': 'stage.grades_6_9',
  'Grades 9–12': 'stage.grades_9_12',
  'All ages': 'stage.all_ages',
}

export function stageLabel(stage: string, t: Translate) {
  const key = STAGE_KEYS[stage]
  return key ? t(key) : stage
}

export function kindMeta(kind: SupportKind, t: Translate) {
  const meta = KIND_META[kind]
  return {
    icon: meta.icon,
    tint: meta.tint,
    label: t(meta.labelKey),
    hint: t(meta.hintKey),
  }
}

export function roomMeta(room: SupportRoom, t: Translate) {
  const meta = ROOM_META[room]
  return {
    art: meta.art,
    label: t(meta.labelKey),
    eyebrow: t(meta.eyebrowKey),
    title: t(meta.titleKey),
    description: t(meta.descriptionKey),
  }
}

/** Room safety rules, in order. */
export const RULE_KEYS: Record<SupportRoom, string[]> = {
  students: [
    'support.rules.students.1',
    'support.rules.students.2',
    'support.rules.students.3',
    'support.rules.students.4',
  ],
  teachers: [
    'support.rules.teachers.1',
    'support.rules.teachers.2',
    'support.rules.teachers.3',
    'support.rules.teachers.4',
  ],
}

export function rules(room: SupportRoom, t: Translate) {
  return RULE_KEYS[room].map((key) => t(key))
}

/** Board etiquette hints shown in the side rail. */
export const TIP_KEYS: Record<SupportRoom, string[]> = {
  students: [
    'support.tip.students.1',
    'support.tip.students.2',
    'support.tip.students.3',
    'support.tip.students.4',
  ],
  teachers: [
    'support.tip.teachers.1',
    'support.tip.teachers.2',
    'support.tip.teachers.3',
    'support.tip.teachers.4',
  ],
}

export function tips(room: SupportRoom, t: Translate) {
  return TIP_KEYS[room].map((key) => t(key))
}

export const QUICK_KEYS: Record<SupportKind, string[]> = {
  question: ['quick.question.1', 'quick.question.2', 'quick.question.3'],
  buddy: ['quick.buddy.1', 'quick.buddy.2', 'quick.buddy.3'],
  tip: ['quick.tip.1', 'quick.tip.2'],
  cover: ['quick.cover.1', 'quick.cover.2'],
  mentor: ['quick.mentor.1', 'quick.mentor.2'],
  resource: ['quick.resource.1', 'quick.resource.2'],
}

export function quickReplies(kind: SupportKind, t: Translate) {
  return QUICK_KEYS[kind].map((key) => t(key))
}
