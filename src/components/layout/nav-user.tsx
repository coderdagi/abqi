import { Link } from '@tanstack/react-router'
import {
  BadgeCheck,
  Bell,
  Check,
  ChevronsUpDown,
  Loader2,
  LogOut,
  Plus,
  Settings,
  Sparkles,
} from 'lucide-react'
import type { SignupRole } from '@/lib/api-auth'
import { useI18n } from '@/lib/i18n'
import { SELF_SERVICE_ROLES, roleLabel } from '@/lib/roles'
import useDialogState from '@/hooks/use-dialog-state'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { MessagesButton } from '@/components/messages-button'
import { NotificationBell } from '@/components/notification-bell'
import { useRoleActions } from '@/components/role-switcher'
import { SignOutDialog } from '@/components/sign-out-dialog'

type NavUserProps = {
  user: {
    name: string
    email: string
    avatar: string
  }
}

export function NavUser({ user }: NavUserProps) {
  const { t } = useI18n()
  const { isMobile } = useSidebar()
  const [open, setOpen] = useDialogState()
  const { roles, activeRole, isOwner, missing, busyRole, switchRole, addRole } =
    useRoleActions()

  return (
    <>
      <div className='flex items-center gap-2'>
        <SidebarMenu className='min-w-0 flex-1'>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton
                  size='lg'
                  className='data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'
                >
                  <Avatar className='size-9 rounded-full'>
                    {user.avatar ? (
                      <AvatarImage src={user.avatar} alt={user.name} />
                    ) : null}
                    <AvatarFallback className='rounded-full bg-tint-lilac text-brand'>
                      {user.name.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className='grid flex-1 text-start text-sm leading-tight'>
                    <span className='truncate font-semibold'>{user.name}</span>
                    {user.email ? (
                      <span className='truncate text-xs'>{user.email}</span>
                    ) : null}
                  </div>
                  <ChevronsUpDown className='ms-auto size-4' />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className='w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-2xl'
                side={isMobile ? 'bottom' : 'right'}
                align='end'
                sideOffset={4}
              >
                <DropdownMenuLabel className='p-0 font-normal'>
                  <div className='flex items-center gap-2 px-1 py-1.5 text-start text-sm'>
                    <Avatar className='size-9 rounded-full'>
                      {user.avatar ? (
                        <AvatarImage src={user.avatar} alt={user.name} />
                      ) : null}
                      <AvatarFallback className='rounded-full bg-tint-lilac text-brand'>
                        {user.name.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className='grid flex-1 text-start text-sm leading-tight'>
                      <span className='truncate font-semibold'>
                        {user.name}
                      </span>
                      {user.email ? (
                        <span className='truncate text-xs'>{user.email}</span>
                      ) : null}
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {roles.length > 0 ? (
                  <>
                    <DropdownMenuLabel className='text-xs text-muted-foreground'>
                      Your roles
                    </DropdownMenuLabel>
                    <DropdownMenuGroup>
                      {roles.map((role) => {
                        const active = role === activeRole
                        const switchable = SELF_SERVICE_ROLES.includes(
                          role as SignupRole
                        )
                        return (
                          <DropdownMenuItem
                            key={role}
                            disabled={
                              !switchable || active || busyRole !== null
                            }
                            onSelect={(e) => {
                              e.preventDefault()
                              void switchRole(role)
                            }}
                          >
                            {busyRole === role ? (
                              <Loader2 className='animate-spin' />
                            ) : active ? (
                              <Check />
                            ) : (
                              <span className='size-4' />
                            )}
                            {roleLabel(role)}
                            {active ? (
                              <span className='ms-auto text-xs text-muted-foreground'>
                                active
                              </span>
                            ) : null}
                          </DropdownMenuItem>
                        )
                      })}
                      {!isOwner &&
                        missing.map((role) => (
                          <DropdownMenuItem
                            key={`add-${role}`}
                            disabled={busyRole !== null}
                            onSelect={(e) => {
                              e.preventDefault()
                              void addRole(role)
                            }}
                          >
                            {busyRole === role ? (
                              <Loader2 className='animate-spin' />
                            ) : (
                              <Plus />
                            )}
                            Add {roleLabel(role)} role
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                  </>
                ) : null}
                <DropdownMenuGroup>
                  <DropdownMenuItem asChild>
                    <Link to='/settings'>
                      <Sparkles />
                      {t('nav.edit_profile')}
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem asChild>
                    <Link to='/settings/account'>
                      <BadgeCheck />
                      {t('nav.account')}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to='/settings/account'>
                      <Settings />
                      {t('nav.settings')}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to='/settings/notifications'>
                      <Bell />
                      {t('nav.notifications')}
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => setOpen(true)}
                >
                  <LogOut />
                  {t('nav.signout')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
        <MessagesButton />
        <NotificationBell />
      </div>

      <SignOutDialog open={!!open} onOpenChange={setOpen} />
    </>
  )
}
