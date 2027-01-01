export type FaqEntry = {
  id: string
  question: string
  answer: string
}

export type FaqSection = {
  id: string
  title: string
  entries: FaqEntry[]
}

export const faqSections: FaqSection[] = [
  {
    id: 'booking',
    title: 'Booking & payment',
    entries: [
      {
        id: 'pay',
        question: 'How do I pay?',
        answer:
          'Payment is manual for now. When a booking is accepted, the booking page shows the official Abqi payment account if one is configured; pay there and enter your transaction reference. An admin checks the reference before the lesson is confirmed. If no account is shown, do not pay anyone — contact Abqi.',
      },
      {
        id: 'receipt-check',
        question: 'How long does receipt checking take?',
        answer:
          'An admin checks transaction references manually. Our target is 12 hours. Notifications are not connected yet, so check your booking page for the status change.',
      },
      {
        id: 'cancel',
        question: 'Can I cancel a lesson?',
        answer:
          'You can cancel from your bookings page. Refunds, if any, are handled manually by the Abqi team — contact us before the lesson so we can agree what happens. There is no automatic refund in the app yet.',
      },
      {
        id: 'receipt-rejected',
        question: 'What if my receipt is rejected?',
        answer:
          'Check the amount and transaction reference on the booking and contact Abqi with the correct reference. Receipt upload is not built yet, and a transaction number must never be reused for another booking.',
      },
    ],
  },
  {
    id: 'lessons',
    title: 'Lessons & materials',
    entries: [
      {
        id: 'class-link',
        question: 'When does the class link appear?',
        answer:
          'Online lessons use Abqi live rooms from your Lessons page once a booking is confirmed, or a link the teacher adds to the booking. If no link or room is available, contact Abqi.',
      },
      {
        id: 'materials',
        question: 'Where do materials appear?',
        answer:
          'Materials are not connected yet. Teachers cannot upload files in Abqi today, so agree any worksheets with your teacher outside the app for now.',
      },
      {
        id: 'dispute',
        question: 'How do I dispute a lesson?',
        answer:
          'If a lesson did not happen, open the lesson and use Dispute, or email help@abqi.et. The Abqi team reviews manually and agrees a reschedule or refund with you.',
      },
      {
        id: 'rate',
        question: 'How do I rate a lesson?',
        answer:
          'After a completed lesson you can leave a star rating and note from your Lessons page. Reviews are shown on the teacher profile.',
      },
    ],
  },
  {
    id: 'safety',
    title: 'Safety & children',
    entries: [
      {
        id: 'consent',
        question: 'Does a parent need to give consent?',
        answer:
          'Yes. A parent or guardian must approve the account before anyone under 18 can book or attend a lesson. The consent is recorded on the booking, and the parent can withdraw it at any time from the child’s profile.',
      },
      {
        id: 'adult-nearby',
        question: 'Should an adult be nearby?',
        answer:
          'For in-person lessons with a minor, an adult should be in the home or close by for the whole lesson. Teachers are asked to confirm an adult is present before they begin, and they will end the session if no adult is available.',
      },
      {
        id: 'recording',
        question: 'Can a lesson be recorded?',
        answer:
          'No one may record a lesson — video, audio or screenshots for sharing — without the consent of everyone taking part, including the parent for a minor. If you see a recording being made, report it and we will treat it as a safety matter.',
      },
      {
        id: 'report',
        question: 'How do I report something?',
        answer:
          'Email help@abqi.et with what happened (the Report form below opens a pre-filled email). In-app safety reporting is not built yet, so please do not rely on a button inside Abqi. If a child is in immediate danger, contact local emergency services first, then email us.',
      },
    ],
  },
  {
    id: 'teachers',
    title: 'For teachers',
    entries: [
      {
        id: 'apply',
        question: 'How do I become a teacher on Abqi?',
        answer:
          'Create your profile with your subjects and availability. Profiles currently go live with a “Verification pending” badge while Abqi rolls out ID and subject checks — only profiles marked Verified have completed those checks.',
      },
      {
        id: 'exam',
        question: 'What is the pass mark on the subject exam?',
        answer:
          'There is no subject exam in Abqi yet. Profiles show Verification pending until an admin verifies the teacher.',
      },
      {
        id: 'material-rule',
        question: 'How often do I need to upload materials?',
        answer:
          'Materials upload is not connected yet, so there is no upload requirement today.',
      },
      {
        id: 'payouts-rides',
        question: 'When do I get paid, and what about travel?',
        answer:
          'Open Earnings: it shows money from payments admin approved. Request a payout to your Telebirr/CBE and admin sends it, then marks it paid with the reference. For a confirmed in-person lesson, request travel support on the In-person page — admin approves the fare and pays it. Nothing is auto-approved.',
      },
    ],
  },
]

export const reportKinds = ['safety', 'problem', 'feedback'] as const

export type ReportKind = (typeof reportKinds)[number]

export const reportKindLabels: Record<ReportKind, string> = {
  safety: 'Safety concern',
  problem: 'Something is broken',
  feedback: 'General feedback',
}

/**
 * Top 10 questions (Phase 3). The words live in the locale dictionaries
 * (`phase3.help_q1` … `phase3.help_a10`) so Amharic and English are both
 * complete; the other locales carry the English text for these long
 * answers until they are translated, which is the sensible fallback and
 * keeps the key-parity test green.
 */
export const topQuestionKeys: {
  id: string
  questionKey: string
  answerKey: string
}[] = Array.from({ length: 10 }, (_, i) => ({
  id: `top-${i + 1}`,
  questionKey: `phase3.help_q${i + 1}`,
  answerKey: `phase3.help_a${i + 1}`,
}))
