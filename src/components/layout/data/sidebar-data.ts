import {
  Baby,
  BookOpenCheck,
  CalendarDays,
  Car,
  ChartNoAxesCombined,
  CircleHelp,
  ClipboardList,
  Coins,
  Command,
  CreditCard,
  Flag,
  History,
  Inbox,
  LayoutDashboard,
  Radio,
  Search,
  Settings,
  Star,
  UserCheck,
  UserRound,
  UsersRound,
  Video,
  Wallet,
} from 'lucide-react'
import {
  type SidebarData,
} from '../types'

/**
 * Nav menus per role (spec §4–7).
 *
 * - Learning  → learner menu   (spec §4)
 * - Family    → parent menu    (spec §5)
 * - Teaching  → teacher menu   (spec §6)
 * - Operations→ admin/owner    (spec §7)
 * - Workspace → common parts   (spec §3)
 *
 * The command palette reads this data too; it dedupes titles and applies
 * the same role filter.
 */
export const sidebarData: SidebarData = {
  user: {
    name: 'Abqi user',
    email: '',
    avatar: '',
  },
  teams: [
    {
      name: 'Abqi',
      logo: Command,
      plan: 'Tutoring platform',
    },
  ],
  navGroups: [
    {
      title: 'Learning',
      roles: ['learner'],
      items: [
        { title: 'Home', url: '/dashboard', icon: LayoutDashboard },
        { title: 'Find teachers', url: '/teachers', icon: Search },
        { title: 'Bookings', url: '/bookings', icon: CalendarDays },
        { title: 'Lessons', url: '/lessons', icon: Video },
        { title: 'Live classes', url: '/live', icon: Radio },
        { title: 'Progress', url: '/progress', icon: ChartNoAxesCombined },
      ],
    },
    {
      title: 'Family',
      roles: ['parent'],
      items: [
        { title: 'Home', url: '/dashboard', icon: LayoutDashboard },
        { title: 'Children', url: '/children', icon: Baby },
        { title: 'Find teachers', url: '/teachers', icon: Search },
        { title: 'Bookings', url: '/bookings', icon: CalendarDays },
        { title: 'Attendance', url: '/attendance', icon: ClipboardList },
        { title: 'Live classes', url: '/live', icon: Radio },
        { title: 'Payments', url: '/payments', icon: CreditCard },
        { title: 'Progress', url: '/progress', icon: ChartNoAxesCombined },
      ],
    },
    {
      title: 'Teaching',
      roles: ['teacher'],
      items: [
        { title: 'Home', url: '/dashboard', icon: LayoutDashboard },
        { title: 'Requests', url: '/requests', icon: Inbox },
        { title: 'Schedule', url: '/schedule', icon: CalendarDays },
        { title: 'Lessons', url: '/lessons', icon: Video },
        { title: 'Live classes', url: '/live', icon: Radio },
        { title: 'Attendance', url: '/attendance', icon: ClipboardList },
        { title: 'Reviews', url: '/reviews', icon: Star },
        { title: 'Earnings', url: '/earnings', icon: Coins },
        { title: 'Profile', url: '/settings', icon: UserRound },
      ],
    },
    {
      title: 'Operations',
      roles: ['admin', 'owner'],
      items: [
        { title: 'Overview', url: '/admin', icon: LayoutDashboard },
        { title: 'Live classes', url: '/live', icon: Radio },
        { title: 'Teachers', url: '/admin/teachers', icon: UserCheck },
        { title: 'Payments', url: '/admin/payments', icon: CreditCard },
        { title: 'Bookings', url: '/admin/bookings', icon: CalendarDays },
        { title: 'Rides', url: '/admin/rides', icon: Car },
        { title: 'Payouts', url: '/admin/payouts', icon: Wallet },
        { title: 'Users', url: '/users', icon: UsersRound },
        {
          title: 'Subjects & exams',
          url: '/admin/subjects',
          icon: BookOpenCheck,
        },
        { title: 'Reports', url: '/admin/reports', icon: Flag },
        { title: 'Audit', url: '/admin/audit', icon: History },
        {
          title: 'Settings',
          url: '/settings',
          icon: Settings,
          roles: ['owner'],
        },
      ],
    },
    {
      title: 'Workspace',
      items: [
        {
          title: 'Settings',
          icon: Settings,
          items: [
            { title: 'Profile', url: '/settings' },
            { title: 'Account', url: '/settings/account' },
            { title: 'Appearance', url: '/settings/appearance' },
            { title: 'Display', url: '/settings/display' },
            { title: 'Notifications', url: '/settings/notifications' },
          ],
        },
        { title: 'Help center', url: '/help-center', icon: CircleHelp },
      ],
    },
  ],
}
