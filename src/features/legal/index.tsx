import { Link } from '@tanstack/react-router'

function LegalPage({
  title,
  sections,
}: {
  title: string
  sections: [string, string][]
}) {
  return (
    <main className='mx-auto max-w-3xl px-4 py-10'>
      <Link to='/' className='text-sm font-medium text-brand'>
        ← Abqi home
      </Link>
      <h1 className='mt-4 text-3xl font-semibold'>{title}</h1>
      <p className='mt-2 text-sm text-muted-foreground'>
        Pilot version, last updated 28 December 2026. Abqi is in pilot in
        Ethiopia; these pages describe how the service works today.
      </p>
      {sections.map(([heading, body]) => (
        <section key={heading} className='mt-6'>
          <h2 className='text-lg font-semibold'>{heading}</h2>
          <p className='mt-1 leading-7 text-muted-foreground'>{body}</p>
        </section>
      ))}
      <p className='mt-8 text-sm text-muted-foreground'>
        Questions: email help@abqi.et or call 0995270894.
      </p>
    </main>
  )
}

export function TermsPage() {
  return (
    <LegalPage
      title='Terms of Service'
      sections={[
        [
          'Accounts',
          'You sign in with Telegram, or with a username and password an Abqi admin created for you. Keep your account safe and do not share your password. There is one Abqi owner account; admin accounts are created only by the owner.',
        ],
        [
          'Teachers and verification',
          'Teacher profiles show their real verification status. A profile marked Verification pending has not completed Abqi checks yet. Only profiles marked Verified have completed the checks Abqi runs today.',
        ],
        [
          'Bookings and payment',
          'A lesson request is not confirmed until the teacher accepts and, where payment is required, an Abqi admin verifies your transaction reference. Pay only to the official account shown on your booking page, check the account name, and never reuse a transaction reference. If no payment account is shown, do not pay anyone.',
        ],
        [
          'Cancellation and refunds',
          'Cancel from your bookings page as early as possible. Refunds and reschedules are handled manually by the Abqi team; contact us before the lesson so we can agree what happens.',
        ],
        [
          'Children and safety',
          'A parent or guardian is responsible for a child account and bookings. An adult should be nearby during lessons with a minor. Do not record lessons without consent from everyone taking part, including the parent. Report safety concerns to help@abqi.et; in immediate danger contact local emergency services first.',
        ],
        [
          'Fair use',
          'Do not misuse Abqi, impersonate others, post false information, or try to access accounts or data that are not yours. Abqi may disable accounts that break these rules.',
        ],
      ]}
    />
  )
}

export function PrivacyPage() {
  return (
    <LegalPage
      title='Privacy Policy'
      sections={[
        [
          'What we store',
          'Your profile (name, role, phone if you add it), Telegram username and ID if you sign in with Telegram, teacher profile details, child profiles a parent creates, bookings, reviews, and lesson check-ins. Passwords for admin-created accounts are stored hashed by our auth provider, never in plain text.',
        ],
        [
          'Why we use it',
          'To run accounts, show teacher profiles, manage bookings and payments verification, keep children safe, and improve the pilot. We do not sell personal data and we do not show ads.',
        ],
        [
          'Who can see it',
          'Teacher profile details you publish are visible to signed-in users. Bookings are visible to the parent, the assigned teacher, and Abqi admin/owner. Child profiles are visible to their parent and Abqi admin/owner.',
        ],
        [
          'Location (only if you share it)',
          'Abqi never tracks your location in the background. For a confirmed in-person lesson you may tap "Share my location": only the other person in that lesson can see it, it stops by itself after the time shown (1 hour), you can stop it any time, and stopping clears the coordinates. The exact meeting address a teacher sets is visible only to that lesson\'s student/parent, teacher, and Abqi admin/owner — never on the public teacher profile.',
        ],
        [
          'Providers',
          'Abqi runs on Vercel (hosting) and Supabase (database and sign-in). Telegram is used only to confirm your identity when you choose Telegram sign-in.',
        ],
        [
          'Your choices',
          'You can update your profile in Settings. To ask what data we hold about you, or to delete your account, email help@abqi.et and we will handle it manually during the pilot.',
        ],
      ]}
    />
  )
}
