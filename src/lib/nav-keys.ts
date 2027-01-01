import { useEffect, useMemo } from 'react'
import { useMessagesStore } from '@/stores/messages-store'
import { useI18n } from '@/lib/i18n'
import { sidebarData } from '@/components/layout/data/sidebar-data'
import type { NavGroup, NavItem } from '@/components/layout/types'

/**
 * The sidebar is data-driven with English titles. This map connects those
 * titles to translation keys so navigating the app never shows a half-English
 * menu — and an unknown title simply falls through as-is.
 */
const NAV_KEYS: Record<string, string> = {
  Learning: 'nav.group.learning',
  Family: 'nav.group.family',
  Teaching: 'nav.group.teaching',
  Workspace: 'nav.group.workspace',
  Operations: 'nav.group.operations',
  Account: 'nav.account',
  Home: 'nav.home',
  Overview: 'nav.overview',
  'Find teachers': 'nav.find_teachers',
  Teachers: 'nav.teachers',
  'My requests': 'nav.my_requests',
  'Learning requests': 'nav.learning_requests',
  'Student needs': 'nav.student_needs',
  'Requests board': 'nav.requests_board',
  'Study circle': 'nav.study_circle',
  'Teacher lounge': 'nav.teacher_lounge',
  'Support circles': 'nav.support_circles',
  Courses: 'nav.courses',
  Bookings: 'nav.bookings',
  Lessons: 'nav.lessons',
  'Live classes': 'nav.live_classes',
  Materials: 'nav.materials',
  Documents: 'nav.documents',
  Progress: 'nav.progress',
  Children: 'nav.children',
  Messages: 'nav.messages',
  Notifications: 'nav.notifications',
  Alerts: 'nav.alerts',
  Needs: 'nav.needs',
  Earnings: 'nav.earnings',
  Schedule: 'nav.schedule',
  Tasks: 'nav.tasks',
  'Teacher onboarding': 'nav.onboarding',
  Profile: 'nav.profile',
  Appearance: 'nav.appearance',
  Display: 'nav.display',
  Settings: 'nav.settings',
  'Help center': 'nav.help',
  Users: 'nav.users',
  Audit: 'nav.audit',
  Reports: 'nav.reports',
  Payments: 'nav.payments',
  Payouts: 'nav.payouts',
  Requests: 'nav.requests',
  Rides: 'nav.rides',
  'Subjects & exams': 'nav.subjects',
  Attendance: 'nav.attendance',
  'In-person': 'nav.in_person',
  'My Lessons': 'nav.my_lessons',
  'Course ads': 'nav.course_ads',
  'My ads': 'nav.my_ads',
  Verification: 'nav.verification',
}

export function navKeyFor(title: string) {
  return NAV_KEYS[title]
}

/** Translate a sidebar title (group, item or shortcut) by its English label. */
export function useNavLabel() {
  const { t } = useI18n()
  return (title: string) => {
    const key = NAV_KEYS[title]
    return key ? t(key) : title
  }
}

function localiseItem(
  item: NavItem,
  label: (title: string) => string
): NavItem {
  if ('items' in item && item.items) {
    return {
      ...item,
      title: label(item.title),
      items: item.items.map((sub) => ({ ...sub, title: label(sub.title) })),
    }
  }
  return { ...item, title: label(item.title) }
}

/** Sidebar data with every label translated for the current language. */
export function useSidebarData() {
  const label = useNavLabel()
  const unreadMessages = useMessagesStore((s) => s.unreadCount)
  const watchMessages = useMessagesStore((s) => s.watch)
  useEffect(() => {
    watchMessages()
  }, [watchMessages])
  return useMemo(
    () => ({
      ...sidebarData,
      navGroups: sidebarData.navGroups.map((group): NavGroup => ({
        ...group,
        title: label(group.title),
        items: group.items.map((item) => {
          const localised = localiseItem(item, label)
          // Unread message count rides on the Messages nav item in
          // whichever portal is active.
          if (
            !('items' in localised && localised.items) &&
            localised.url === '/messages' &&
            unreadMessages > 0
          ) {
            return {
              ...localised,
              badge: unreadMessages > 9 ? '9+' : String(unreadMessages),
            }
          }
          return localised
        }),
      })),
    }),
    [label, unreadMessages]
  )
}
