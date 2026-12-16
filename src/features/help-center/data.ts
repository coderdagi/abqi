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
          'You pay inside Abki when you confirm a booking — telebirr, CBE Birr or a bank card. The teacher only receives the booking once the payment clears, so no lesson ever starts unpaid. You will see the status change from Pending to Confirmed on the booking card.',
      },
      {
        id: 'receipt-check',
        question: 'How long does receipt checking take?',
        answer:
          'A person checks every receipt, and our target is 12 hours. You get a notification the moment it is approved — there is no need to resubmit or message us while you wait. Uploads made after 4:00 PM are checked the next morning.',
      },
      {
        id: 'cancel',
        question: 'Can I cancel a lesson?',
        answer:
          'Yes. Cancel at least 24 hours before the lesson and the cancellation is free with a full refund. Cancelling inside the 24-hour window keeps a R10 cancellation fee, and the rest is returned to the payment method you booked with, usually within 3 working days.',
      },
      {
        id: 'receipt-rejected',
        question: 'What if my receipt is rejected?',
        answer:
          'Open the booking, fix the amount so it matches the lesson total exactly, and upload the corrected receipt. A transaction number can only be used once, so never reuse a receipt from another booking — the original attempt stays closed and your new upload is checked as a fresh submission.',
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
          'The class link appears only after the booking is confirmed — a teacher cannot open a class early. It shows on the lesson card in your Schedule 10 minutes before the start time. If it is not there yet, refresh the page; links never go live before payment and receipt checks clear.',
      },
      {
        id: 'materials',
        question: 'Where do materials appear?',
        answer:
          'Every lesson has a Materials tab with the PDFs, images and links your teacher shared. New files are announced in the lesson chat, and everything stays available after the lesson ends so you can revise whenever you want.',
      },
      {
        id: 'dispute',
        question: 'How do I dispute a lesson?',
        answer:
          'If a lesson did not happen, was cut short or the teacher did not show, open the lesson and tap Dispute within 48 hours of the scheduled end time. Our team reads both sides, then refunds or reschedules — disputes raised after 48 hours are reviewed but not guaranteed.',
      },
      {
        id: 'rate',
        question: 'How do I rate a lesson?',
        answer:
          'You have 48 hours after the lesson to leave 1–5 stars with an optional note. Ratings stay hidden until both sides have rated, and they cannot be edited afterwards — so take a moment before you submit.',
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
          'Use the Report button on a profile, chat or lesson and pick what happened. Anything marked as a safety concern is handled the same day; other reports are answered within two working days. Reports are confidential — the person you report is never told who reported them.',
      },
    ],
  },
  {
    id: 'teachers',
    title: 'For teachers',
    entries: [
      {
        id: 'apply',
        question: 'How do I become a teacher on Abki?',
        answer:
          'Four steps: apply with your profile and subjects, pass the subject exam, complete a short interview with our team, then finish the ID and reference check. Once all four are done your profile goes live and you can accept bookings — most applications take about a week.',
      },
      {
        id: 'exam',
        question: 'What is the pass mark on the subject exam?',
        answer:
          '70%. If you score below it you can retake the exam after 30 days, and we email the topics to review first. Your first retake is free, and you can keep preparing with the practice set in your teacher dashboard.',
      },
      {
        id: 'material-rule',
        question: 'How often do I need to upload materials?',
        answer:
          'At least one new material every 15 days for each subject you teach. This keeps your profile active and your students supplied — teachers who miss two rounds in a row have bookings paused until the next upload.',
      },
      {
        id: 'payouts-rides',
        question: 'When do I get paid, and what about travel?',
        answer:
          'Payouts run every week, on Thursday, for everything cleared before Tuesday — sent to your bank or mobile wallet with a statement you can download. For in-person lessons more than 5 km away, request ride support on the booking before you leave and Abki contributes to your trip.',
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
