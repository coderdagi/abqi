import { useEffect } from 'react'
import { useLocation } from '@tanstack/react-router'

const SITE = 'https://abqi.org.et'

const PUBLIC_PAGES: Record<string, { title: string; description: string }> = {
  '/': {
    title: 'Abqi | Find Teachers & Tutors in Ethiopia — አብቂ መምህራን ይፈልጉ',
    description:
      'Abqi connects students and parents with teachers and trainers in Ethiopia. Book lessons, learn online or in person. አብቂ ተማሪዎችን ከመምህራን ጋር ያገናኛል። Call 0995270894.',
  },
  '/sign-in': {
    title: 'Sign in | Abqi — ግባ',
    description:
      'Sign in to Abqi with Telegram or the username an admin gave you.',
  },
  '/sign-up': {
    title: 'Create an account | Abqi — መለያ ፍጠር',
    description:
      'Create an Abqi account as a student, parent, or teacher in Ethiopia.',
  },
  '/terms': {
    title: 'Terms of Service | Abqi',
    description: 'Abqi terms of service for students, parents, and teachers.',
  },
  '/privacy': {
    title: 'Privacy Policy | Abqi',
    description: 'How Abqi handles your data and protects your privacy.',
  },
  '/about': {
    title: 'About Abqi | Teachers & Tutors in Ethiopia',
    description:
      'How Abqi connects students and parents with teachers and trainers in Ethiopia. Book lessons online or in person. Call 0995270894.',
  },
  '/ads': {
    title: 'Course Ads | Abqi — የኮርስ ማስታወቂያዎች',
    description:
      'Browse course ads from verified teachers in Ethiopia on Abqi. Mathematics, English, Physics, exam preparation and more. Call 0995270894.',
  },
  '/contact': {
    title: 'Contact Abqi | Call 0995270894',
    description:
      'Contact Abqi for booking, payment, and account help. Call 0995270894, email help@abqi.et, or open the Telegram bot @Abqibot.',
  },
  '/faq': {
    title: 'Questions & Answers | Abqi',
    description:
      'How Abqi sign-in, booking, CBE and Telebirr payment, manual payment checking, cancelling, and teacher joining work.',
  },
  '/student-guide': {
    title: 'Student & Parent Guide | Abqi',
    description:
      'Five plain steps to find a teacher, request a lesson, pay by CBE or Telebirr, and get a confirmed booking on Abqi.',
  },
  '/teacher-guide': {
    title: 'Teacher Guide | Join Abqi',
    description:
      'Teacher checklist to join Abqi in Ethiopia: create a Teacher account, complete your profile, get verified, and receive lesson requests.',
  },
  '/refund-policy': {
    title: 'Refunds & Cancelling | Abqi',
    description:
      'How to cancel an Abqi lesson and ask for a refund or reschedule. Refunds are agreed manually with the Abqi team.',
  },
}

function setMeta(selector: string, attr: string, value: string) {
  const el = document.head.querySelector(selector)
  if (el) el.setAttribute(attr, value)
}

/**
 * Per-route title/description/canonical for the SPA.
 * Public pages are indexable; every signed-in/private page is noindex
 * so admin, bookings and payments never appear in search results.
 */
export function SeoManager() {
  const { pathname } = useLocation()

  useEffect(() => {
    const page = PUBLIC_PAGES[pathname]
    const isTeacherProfile = pathname.startsWith('/t/')
    const indexable = Boolean(page) || isTeacherProfile || pathname.startsWith('/ad/')
    const title =
      page?.title ?? (isTeacherProfile ? 'Teacher profile | Abqi' : 'Abqi')
    const description =
      page?.description ??
      (isTeacherProfile
        ? 'View this teacher on Abqi — subjects, format and verification status. Create an account to request a lesson.'
        : 'Abqi connects students and parents with teachers and trainers in Ethiopia.')
    const canonical = `${SITE}${pathname === '/' ? '/' : pathname}`

    document.title = title
    setMeta('meta[name="description"]', 'content', description)
    setMeta(
      'meta[name="robots"]',
      'content',
      indexable
        ? 'index, follow, max-image-preview:large, max-snippet:-1'
        : 'noindex, nofollow'
    )
    setMeta('link[rel="canonical"]', 'href', canonical)
    setMeta('meta[property="og:title"]', 'content', title)
    setMeta('meta[property="og:description"]', 'content', description)
    setMeta('meta[property="og:url"]', 'content', canonical)
    setMeta('meta[name="twitter:title"]', 'content', title)
    setMeta('meta[name="twitter:description"]', 'content', description)
  }, [pathname])

  return null
}
