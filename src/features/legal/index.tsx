import { Link } from '@tanstack/react-router'
import { useI18n } from '@/lib/i18n'
import { usePageMeta } from '@/lib/seo'
import { LEGAL_EFFECTIVE_DATE, TERMS_VERSION } from '@/lib/consent'

/**
 * Pilot Terms / Privacy (Phase 3, P1-8). Plain, honest text describing how
 * Abqi actually works today — no invented company registration, tax, or
 * address details. Legal review is still pending (flagged in the PR); the
 * version constant in src/lib/consent.ts must be bumped when this text
 * changes materially.
 */

function LegalShell({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const { t } = useI18n()
  return (
    <main
      id='content'
      className='mx-auto w-full max-w-3xl space-y-6 p-4 py-10 sm:p-6'
    >
      <nav className='flex flex-wrap gap-4 text-sm'>
        <Link to='/' className='font-medium text-primary underline'>
          Abqi
        </Link>
        <Link to='/discover' className='underline'>
          {t('phase3.discover_teachers')}
        </Link>
        <Link to='/terms' className='underline'>
          {t('landing.terms')}
        </Link>
        <Link to='/privacy' className='underline'>
          {t('landing.privacy')}
        </Link>
      </nav>
      <header className='space-y-2'>
        <h1 className='font-display text-3xl font-semibold'>{title}</h1>
        <p className='text-sm text-muted-foreground'>
          Effective {LEGAL_EFFECTIVE_DATE} · Version {TERMS_VERSION} · Pilot
          terms for abqi.org.et
        </p>
      </header>
      <div className='space-y-5 leading-7 text-foreground/90'>{children}</div>
      <footer className='border-t pt-4 text-sm text-muted-foreground'>
        Questions about these terms or your data: email{' '}
        <a href='mailto:help@abqi.et' className='underline'>
          help@abqi.et
        </a>
        .
      </footer>
    </main>
  )
}

function Section({
  heading,
  children,
}: {
  heading: string
  children: React.ReactNode
}) {
  return (
    <section className='space-y-2'>
      <h2 className='text-lg font-semibold'>{heading}</h2>
      {children}
    </section>
  )
}

export function TermsPage() {
  usePageMeta(
    'Terms of Service — Abqi',
    'Pilot terms for Abqi, the tutoring and training marketplace for learners, families, teachers and trainers in Ethiopia.',
    '/terms'
  )
  return (
    <LegalShell title='Terms of Service'>
      <Section heading='1. What Abqi is'>
        <p>
          Abqi is a marketplace that connects learners, parents and teachers
          in Ethiopia (starting in Addis Ababa) for online and in-person
          lessons. Abqi provides the platform — discovery, booking requests,
          lesson tools and payment verification — but lessons are provided by
          independent teachers, not by Abqi employees. Abqi is currently in a
          pilot phase, so features and these terms may change; the version
          you accepted is recorded on your account.
        </p>
      </Section>
      <Section heading='2. Accounts and age'>
        <p>
          You must be 18 or older to create an account. Children do not hold
          Abqi accounts: a parent or guardian creates the account, adds the
          child, and confirms parental consent when booking for that child.
          Adult learners may book lessons for themselves. Keep your password
          private and tell us at help@abqi.et if you suspect misuse of your
          account. One person, one account; give accurate information.
        </p>
      </Section>
      <Section heading='3. Teacher verification — read the badge'>
        <p>
          Teachers list themselves on Abqi. Only a profile showing the
          “Verified” badge has completed Abqi's identity and qualification
          checks. A profile marked “Verification pending” has not completed
          those checks yet, whatever the teacher writes about themselves.
          Check the badge before booking, especially for in-person lessons
          involving a child, and never move communication or payment off the
          platform at a teacher's request.
        </p>
      </Section>
      <Section heading='4. Bookings'>
        <p>
          A booking is a request until the teacher accepts it. Times are
          agreed between you and the teacher; availability shown on profiles
          is indicative, not a guarantee. If you need to cancel or reschedule,
          message the teacher as early as possible and cancel in the app so
          the record is clear. Repeated no-shows may lead to account limits.
        </p>
      </Section>
      <Section heading='5. Payments (manual, with reference)'>
        <p>
          During the pilot, lesson payments are made by manual Telebirr or
          Commercial Bank of Ethiopia transfer to the account details shown
          in the app after a booking is accepted. Always check that the
          account name shown by your payment app matches the name in Abqi
          before sending money — stop and contact help@abqi.et if it does
          not. After paying, submit your transaction reference (and receipt,
          where asked) in the app. A payment is only confirmed once an Abqi
          admin has matched the reference against the account statement;
          submitting a reference alone does not confirm payment. If payment
          details are not shown in the app, do not pay anyone who claims to
          collect for Abqi.
        </p>
      </Section>
      <Section heading='6. Safety and conduct'>
        <p>
          Treat other users with respect. Harassment, discrimination, sexual
          content involving minors, fraud, and attempts to take children or
          payments off-platform are prohibited and may lead to immediate
          suspension and, where appropriate, referral to the authorities. Use
          the report and block tools in the app, or email help@abqi.et, to
          report a safety concern. If a child is in immediate danger, contact
          local emergency services first.
        </p>
      </Section>
      <Section heading='7. Content and materials'>
        <p>
          Teachers are responsible for the accuracy of their profiles and
          materials. You keep ownership of content you upload and give Abqi
          permission to display it as needed to run the service. Do not
          upload content you do not have the right to share.
        </p>
      </Section>
      <Section heading='8. Liability and changes'>
        <p>
          Abqi works to keep the platform accurate and available but cannot
          guarantee uninterrupted service or the conduct of independent
          teachers. Nothing in these terms limits liability that cannot be
          limited under Ethiopian law. We may update these terms during the
          pilot; material changes will be announced in the app or by email,
          and continued use after the effective date counts as acceptance.
          These terms are governed by the laws of Ethiopia.
        </p>
      </Section>
    </LegalShell>
  )
}

export function PrivacyPage() {
  usePageMeta(
    'Privacy Policy — Abqi',
    'How Abqi collects, uses and protects learner, parent, teacher and trainee data during the pilot.',
    '/privacy'
  )
  return (
    <LegalShell title='Privacy Policy'>
      <Section heading='1. What we collect'>
        <p>
          Account data (name, email, role, phone if you add it); profile data
          teachers choose to publish (subjects, area, price, bio,
          qualifications); booking data (learner name, subject, date/time,
          format, status, notes); child profiles a parent creates (name,
          grade, birth year if provided, subjects, consent note); payment
          references and receipt files you submit for verification; safety
          reports and verification documents; and basic technical data needed
          to run and secure the service (such as error reports without form
          contents).
        </p>
      </Section>
      <Section heading='2. What is public'>
        <p>
          Teacher directory profiles are public so families can discover
          teachers without an account: name, subjects, grades, area, price,
          rating, verification status and the bio/qualifications the teacher
          published. Email addresses, phone numbers, child profiles, bookings
          and payment details are never shown publicly.
        </p>
      </Section>
      <Section heading='3. How we use it'>
        <p>
          To run accounts, bookings, lessons and reviews; to verify teachers
          and payments; to handle safety reports; to send service messages
          about your bookings; and to fix errors and improve the pilot. We do
          not sell personal data.
        </p>
      </Section>
      <Section heading='4. Children'>
        <p>
          Child data is provided and controlled by the parent or guardian who
          holds the account, is used only to arrange and run that child's
          lessons, and is visible to the booked teacher and Abqi admins as
          needed for the lesson and for safety. Parents can ask us to correct
          or delete a child's profile at help@abqi.et.
        </p>
      </Section>
      <Section heading='5. Where data lives and who processes it'>
        <p>
          Abqi runs on Supabase (database, authentication and file storage)
          and Vercel (hosting of this website). Payment verification uses the
          reference and receipt you submit; the transfer itself happens in
          your Telebirr or bank app, under that provider's terms.
        </p>
      </Section>
      <Section heading='6. Retention and your choices'>
        <p>
          We keep account, booking and payment-verification records while
          your account is active and as needed afterwards for safety,
          disputes and legal obligations. Safety reports and verification
          documents are kept only as long as needed for review and audit.
          You may request access, correction, export or deletion of your data
          by emailing help@abqi.et; some records may need to be retained
          where the law or an open dispute requires it.
        </p>
      </Section>
      <Section heading='7. Security and contact'>
        <p>
          Access to private data is restricted by database row-level security
          and admin-only review queues, and verification/receipt files are
          stored in private buckets. No system is perfectly secure — use a
          strong, unique password. For privacy questions or requests, email{' '}
          <a href='mailto:help@abqi.et' className='underline'>
            help@abqi.et
          </a>
          . This policy may be updated during the pilot; the version you
          accepted is recorded on your account.
        </p>
      </Section>
    </LegalShell>
  )
}
