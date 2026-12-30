import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Link2, Mail, Phone, Send, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const ABQI_PHONE_DISPLAY = '0995270894'
export const ABQI_PHONE_HREF = 'tel:+251995270894'
export const ABQI_EMAIL = 'help@abqi.et'
export const ABQI_TELEGRAM_URL = 'https://t.me/Abqibot?startapp=home'
export const ABQI_SITE = 'https://abqi.org.et'

/** Share Abqi (or the current page) — native share sheet, copy fallback. */
export function ShareAbqiButton({ className }: { className?: string }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : ABQI_SITE
    const data = {
      title: 'Abqi — Find teachers in Ethiopia',
      text: 'Find teachers and trainers in Ethiopia on Abqi. Book lessons online or in person.',
      url,
    }
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await navigator.share(data)
        return
      } catch {
        /* user closed the sheet — fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard unavailable — nothing honest left to do */
    }
  }
  return (
    <Button type='button' variant='outline' onClick={share} className={className}>
      {copied ? <Check className='size-4' /> : <Share2 className='size-4' />}
      {copied ? 'Link copied' : 'Share Abqi'}
    </Button>
  )
}

/** Phone / email / Telegram — the same contact block on every info page. */
export function ContactBlock() {
  return (
    <div className='mt-8 rounded-2xl border border-border/70 bg-card p-5'>
      <h2 className='text-base font-semibold'>Talk to Abqi</h2>
      <ul className='mt-3 space-y-1 text-sm'>
        <li>
          <a
            href={ABQI_PHONE_HREF}
            className='inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline'
          >
            <Phone className='size-4' aria-hidden='true' />
            Call <span dir='ltr'>{ABQI_PHONE_DISPLAY}</span>
          </a>
        </li>
        <li>
          <a
            href={`mailto:${ABQI_EMAIL}`}
            className='inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline'
          >
            <Mail className='size-4' aria-hidden='true' />
            {ABQI_EMAIL}
          </a>
        </li>
        <li>
          <a
            href={ABQI_TELEGRAM_URL}
            target='_blank'
            rel='noreferrer'
            className='inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline'
          >
            <Send className='size-4' aria-hidden='true' />
            Telegram bot @Abqibot
          </a>
        </li>
      </ul>
      <div className='mt-3 flex flex-wrap gap-2'>
        <ShareAbqiButton />
        <Button asChild variant='outline'>
          <a
            href={`https://t.me/share/url?url=${encodeURIComponent(ABQI_SITE)}&text=${encodeURIComponent('Find teachers in Ethiopia on Abqi')}`}
            target='_blank'
            rel='noreferrer'
          >
            <Link2 className='size-4' /> Share on Telegram
          </a>
        </Button>
      </div>
    </div>
  )
}

function InfoPage({
  title,
  intro,
  sections,
}: {
  title: string
  intro: string
  sections: [string, string[]][]
}) {
  return (
    <main className='mx-auto max-w-3xl px-4 py-10'>
      <Link to='/' className='text-sm font-medium text-brand'>
        ← Abqi home
      </Link>
      <h1 className='mt-4 text-3xl font-semibold'>{title}</h1>
      <p className='mt-2 leading-7 text-muted-foreground'>{intro}</p>
      {sections.map(([heading, lines]) => (
        <section key={heading} className='mt-7'>
          <h2 className='text-lg font-semibold'>{heading}</h2>
          {lines.length === 1 ? (
            <p className='mt-1 leading-7 text-muted-foreground'>{lines[0]}</p>
          ) : (
            <ol className='mt-2 list-decimal space-y-1.5 ps-5 leading-7 text-muted-foreground'>
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ol>
          )}
        </section>
      ))}
      <ContactBlock />
      <p className='mt-6 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground'>
        <a href='/about' className='inline-flex min-h-11 items-center hover:underline'>About</a>
        <a href='/faq' className='inline-flex min-h-11 items-center hover:underline'>FAQ</a>
        <a href='/student-guide' className='inline-flex min-h-11 items-center hover:underline'>Student guide</a>
        <a href='/teacher-guide' className='inline-flex min-h-11 items-center hover:underline'>Teacher guide</a>
        <a href='/refund-policy' className='inline-flex min-h-11 items-center hover:underline'>Refunds &amp; cancelling</a>
        <a href='/contact' className='inline-flex min-h-11 items-center hover:underline'>Contact</a>
        <a href='/terms' className='inline-flex min-h-11 items-center hover:underline'>Terms</a>
        <a href='/privacy' className='inline-flex min-h-11 items-center hover:underline'>Privacy</a>
      </p>
    </main>
  )
}

export function AboutPage() {
  return (
    <InfoPage
      title='About Abqi'
      intro='Abqi connects students and parents with teachers and trainers in Ethiopia. You can book lessons online or in person, in plain steps, from your phone.'
      sections={[
        [
          'How Abqi works',
          [
            'Choose Teacher or Student when you create your account, then sign in with Telegram — or with the username and password an Abqi admin gave you.',
            'Find a teacher by subject, area, and format. Check the profile: subjects, price, and verification status are shown honestly.',
            'Send a lesson request. Pay only after the teacher accepts, to the official account shown on your booking.',
            'An Abqi admin checks your payment reference by hand. Your booking is confirmed only after that check.',
          ],
        ],
        [
          'What “verified” means',
          [
            'Only a profile marked Verified has completed the checks Abqi runs today. A profile marked Verification pending has not finished those checks yet — the status is always shown on the profile.',
          ],
        ],
        [
          'Abqi today',
          [
            'Abqi is in pilot in Ethiopia. Some parts are still being built and are labelled “not connected” in the app instead of pretending to work. If something is unclear, call us — a person will help.',
          ],
        ],
      ]}
    />
  )
}

export function ContactPage() {
  return (
    <InfoPage
      title='Contact Abqi'
      intro='Questions about a booking, a payment, or your account? Call us, email us, or open the Telegram bot. For a payment question, have your transaction reference ready.'
      sections={[
        [
          'Fastest help',
          [
            'Call 0995270894 for booking, payment, and account help.',
            'Email help@abqi.et — include your username and, for payments, the transaction reference.',
            'Telegram: @Abqibot is the official Abqi bot used for sign-in.',
          ],
        ],
        [
          'Report a safety problem',
          [
            'Email help@abqi.et or call 0995270894 and tell us what happened. If someone is in immediate danger, contact local emergency services first, then tell us.',
          ],
        ],
      ]}
    />
  )
}

export function FaqPage() {
  return (
    <InfoPage
      title='Questions & answers'
      intro='Short answers to the questions people ask most. Still stuck? Call 0995270894.'
      sections={[
        [
          'How do I sign in?',
          [
            'With Telegram in one tap, or with the username and password an Abqi admin created for you. New users choose Teacher or Student first. There is no email code.',
          ],
        ],
        [
          'How do I book a lesson?',
          [
            'Find a teacher, send a request, and wait for the teacher to accept. Then pay and send the transaction reference. An admin checks it by hand and confirms your booking.',
          ],
        ],
        [
          'How do I pay?',
          [
            'Pay by CBE or Telebirr to the official account shown on your booking page, check the account name before you send, then enter the transaction reference from your confirmation. Never reuse a reference, and never pay an account that is not shown on your booking.',
          ],
        ],
        [
          'When is my booking confirmed?',
          [
            'Only after the teacher accepts and an Abqi admin approves your payment reference. “Admin checking” means we have your reference and are verifying it — it is not confirmed yet.',
          ],
        ],
        [
          'Can I cancel or get a refund?',
          [
            'Cancel from your bookings page as early as you can, then contact us before the lesson. Refunds and reschedules are agreed manually with the Abqi team — see the refunds page.',
          ],
        ],
        [
          'I am a teacher. How do I join?',
          [
            'Create an account and choose Teacher, complete your profile with subjects, area, format, and price, upload ID front/back, a selfie holding your ID and your CV on the Verification page, then submit. Only verified teachers are listed for booking.',
          ],
        ],
        [
          'Is my child safe?',
          [
            'A parent or guardian is responsible for a child account and bookings, and an adult should be nearby during lessons with a minor. Report any safety concern to help@abqi.et or 0995270894.',
          ],
        ],
      ]}
    />
  )
}

export function StudentGuidePage() {
  return (
    <InfoPage
      title='Student & parent guide'
      intro='Five plain steps from finding a teacher to a confirmed lesson.'
      sections={[
        [
          'Your steps',
          [
            'Create your account: choose Student (or Parent), then sign in with Telegram — or use the username and password an admin gave you.',
            'Find a teacher: search by subject, area, online or in person, and price. Check the verification status on the profile.',
            'Send a request with the subject and time you want. Wait for the teacher to accept — do not pay yet.',
            'Pay the account shown on your booking (CBE or Telebirr), check the account name, then enter the transaction reference.',
            'Wait for “Paid & confirmed”. An admin checks every payment by hand, so this step is not instant.',
          ],
        ],
        [
          'Payment instructions',
          [
            'CBE: 1000721004396 — Dagmawi Amare. Telebirr: 0995270894 — haregewoin G/medhin. Always confirm the name on your booking page before sending, keep your confirmation, and never reuse a transaction reference.',
          ],
        ],
        [
          'If something goes wrong',
          [
            'Teacher has not answered, payment stuck on “Admin checking”, or you need to cancel: call 0995270894 or email help@abqi.et with your username and reference.',
          ],
        ],
      ]}
    />
  )
}

export function TeacherGuidePage() {
  return (
    <InfoPage
      title='Teacher guide'
      intro='Join Abqi as a teacher or trainer, get verified, and receive lesson requests from students and parents.'
      sections={[
        [
          'Teacher checklist',
          [
            'Create your account and choose Teacher, then sign in with Telegram — or use the username and password an admin gave you.',
            'Complete your profile: subjects, grades or levels, area, online or in person, and your price (per hour, lesson, week, month or course).',
            'Use a clear photo and a short, honest description of your experience. Do not claim qualifications you do not have.',
            'Open Verification in the app and upload your ID front, ID back, a selfie holding your ID and your CV (certificates optional), then submit for review. Documents are private — only Abqi admin can see them. Only verified teachers are listed for booking and can show course ads.',
            'Answer lesson requests quickly: accept only times you can really teach.',
            'Teach the confirmed lesson, then mark it complete so the student can review you.',
          ],
        ],
        [
          'Payments',
          [
            'Students pay Abqi by CBE or Telebirr and an admin verifies each payment by hand before the booking is confirmed. Never ask a student to pay you directly outside Abqi for an Abqi booking.',
          ],
        ],
        [
          'Safety and honesty',
          [
            'Keep lessons professional, never record without consent from everyone taking part (including the parent for a minor), and report safety concerns to help@abqi.et or 0995270894.',
          ],
        ],
      ]}
    />
  )
}

export function RefundPolicyPage() {
  return (
    <InfoPage
      title='Refunds & cancelling'
      intro='Plain rules for cancelling a lesson and asking for a refund. During the pilot, refunds and reschedules are handled manually by the Abqi team.'
      sections={[
        [
          'Cancelling',
          [
            'Cancel from your bookings page as early as possible — the earlier, the easier it is to reschedule or refund.',
            'If you cannot cancel in the app, call 0995270894 or email help@abqi.et before the lesson time.',
          ],
        ],
        [
          'Refunds',
          [
            'If you paid and the lesson does not happen, contact us with your username and transaction reference. We check the payment record by hand and agree a reschedule or a refund with you.',
            'A payment that an admin has not approved yet is not a confirmed booking. If your reference is rejected, the reason is shown on your booking and you can correct it or contact us.',
            'Never pay twice for the same lesson, and never reuse a transaction reference. If you think you paid by mistake, call us before paying again.',
          ],
        ],
        [
          'Teacher cancels',
          [
            'If the teacher cancels a confirmed lesson, contact us and we will help you reschedule with the same teacher, choose another teacher, or agree a refund.',
          ],
        ],
      ]}
    />
  )
}
