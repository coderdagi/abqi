/** Business rule R01: subject exam pass mark (percent). */
export const PASS_MARK = 70

/** Max upload size for ID / credential files. */
export const MAX_FILE_MB = 5

export const SUBJECTS = [
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'Guitar',
  'Music theory',
  'Homework help',
] as const

export const AREAS = [
  'Bole',
  'Kazanchis',
  'Piassa',
  'Sarbet',
  'Megenagna',
  'Gerji',
  'Summit',
  'Kality',
  'Ayat',
  'Yeka',
] as const

export const FORMATS = [
  { id: 'online', label: 'Online' },
  { id: 'in_person', label: 'In person' },
] as const

export const WEEKDAYS = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const

export type StepId =
  'account' | 'application' | 'documents' | 'exam' | 'review' | 'availability'

export interface StepMeta {
  id: StepId
  label: string
}

export const STEPS: StepMeta[] = [
  { id: 'account', label: 'Account' },
  { id: 'application', label: 'Application' },
  { id: 'documents', label: 'ID & credentials' },
  { id: 'exam', label: 'Subject exam' },
  { id: 'review', label: 'Admin review' },
  { id: 'availability', label: 'Price & availability' },
]

export interface ExamQuestion {
  question: string
  options: string[]
  answer: number
}

/** Six multiple-choice questions — math, English and science basics. */
export const EXAM_QUESTIONS: ExamQuestion[] = [
  {
    question: 'What is 15% of 200?',
    options: ['15', '25', '30', '40'],
    answer: 2,
  },
  {
    question: 'Solve for x: 3x + 6 = 21',
    options: ['x = 3', 'x = 5', 'x = 7', 'x = 9'],
    answer: 1,
  },
  {
    question: 'Which word is a synonym of "rapid"?',
    options: ['Slow', 'Quick', 'Heavy', 'Quiet'],
    answer: 1,
  },
  {
    question: 'Choose the correct sentence.',
    options: [
      'She don’t like tea.',
      'She doesn’t likes tea.',
      'She doesn’t like tea.',
      'She not like tea.',
    ],
    answer: 2,
  },
  {
    question: 'What is the chemical formula of water?',
    options: ['CO₂', 'O₂', 'H₂O', 'NaCl'],
    answer: 2,
  },
  {
    question: 'Which planet is known as the Red Planet?',
    options: ['Venus', 'Mars', 'Jupiter', 'Saturn'],
    answer: 1,
  },
]

export interface AccountData {
  name: string
  phone: string
  email: string
}

export interface ApplicationData {
  bio: string
  subjects: string[]
  area: string
  formats: string[]
  price: string
}

export interface TimeSlot {
  id: string
  day: string
  start: string
  end: string
}

export type ReviewState = 'waiting' | 'approved' | 'rejected'

export interface ExamResult {
  score: number
  passed: boolean
  retryDate: string | null
}

export type ApplicationStatus = 'Draft' | 'Submitted' | 'Approved' | 'Rejected'

export const REJECTION_REASON =
  'ID document is unreadable — please re-upload a clearer photo.'

export const STEP_HINTS: Record<StepId, string> = {
  account: 'Enter your name, phone and email to continue',
  application: 'Fill in your bio, subjects, area, formats and price',
  documents: 'Upload both your ID document and your credential',
  exam: 'Pass the subject exam to continue',
  review: 'Your application must be submitted to continue',
  availability: 'Add at least one weekly time slot to finish',
}
