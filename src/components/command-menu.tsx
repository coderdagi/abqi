import React from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowRight, ChevronRight, Laptop, Moon, Sun } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { inActivePortal } from '@/lib/portals'
import { useSearch } from '@/context/search-provider'
import { useTheme } from '@/context/theme-provider'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { sidebarData } from './layout/data/sidebar-data'
import { type NavGroup, type NavItem } from './layout/types'
import { ScrollArea } from './ui/scroll-area'

/** Same visibility rule as the sidebar (app-sidebar.tsx); owner sees all. */
// Separate portals: only the active role's portal is searchable.
function itemVisible(item: NavItem, activeRole: string | undefined) {
  return inActivePortal(activeRole, item.roles)
}

function filterItems(
  items: NavItem[],
  activeRole: string | undefined
): NavItem[] {
  return items
    .filter((item) => itemVisible(item, activeRole))
    .map((item) =>
      'items' in item && item.items
        ? {
            ...item,
            items: item.items.filter((sub) =>
              inActivePortal(activeRole, sub.roles)
            ),
          }
        : item
    )
}

/**
 * Drop duplicate top-level items across groups, keeping the first
 * occurrence in display order. Link items are keyed by title (so "Home"
 * appears once for a signed-out visitor); collapsibles have no url and
 * are only deduped when their title repeats, so nested options such as
 * "Settings Account" are never deduped away.
 */
function dedupeItems(groups: NavGroup[]): NavGroup[] {
  const seen = new Set<string>()
  return groups.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      const key = item.url ? item.title : `collapsible:${item.title}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }),
  }))
}

export function CommandMenu() {
  const navigate = useNavigate()
  const { setTheme } = useTheme()
  const { open, setOpen } = useSearch()
  const { auth } = useAuthStore()

  const roles = auth.user?.role?.[0]

  const runCommand = React.useCallback(
    (command: () => unknown) => {
      setOpen(false)
      command()
    },
    [setOpen]
  )

  const navGroups = dedupeItems(
    sidebarData.navGroups
      .filter((group) => inActivePortal(roles, group.roles))
      .map((group) => ({ ...group, items: filterItems(group.items, roles) }))
  ).filter((group) => group.items.length > 0)

  return (
    <CommandDialog modal open={open} onOpenChange={setOpen}>
      <CommandInput placeholder='Type a command or search...' />
      <CommandList>
        <ScrollArea type='hover' className='h-72 pe-1'>
          <CommandEmpty>No results found.</CommandEmpty>
          {navGroups.map((group) => (
            <CommandGroup key={group.title} heading={group.title}>
              {group.items.map((navItem, i) => {
                if (navItem.url)
                  return (
                    <CommandItem
                      key={`${navItem.url}-${i}`}
                      value={navItem.title}
                      onSelect={() => {
                        runCommand(() => navigate({ to: navItem.url }))
                      }}
                    >
                      <div className='flex size-4 items-center justify-center'>
                        <ArrowRight className='size-2 text-muted-foreground/80' />
                      </div>
                      {navItem.title}
                    </CommandItem>
                  )

                return navItem.items?.map((subItem, i) => (
                  <CommandItem
                    key={`${navItem.title}-${subItem.url}-${i}`}
                    value={`${navItem.title}-${subItem.url}`}
                    onSelect={() => {
                      runCommand(() => navigate({ to: subItem.url }))
                    }}
                  >
                    <div className='flex size-4 items-center justify-center'>
                      <ArrowRight className='size-2 text-muted-foreground/80' />
                    </div>
                    {navItem.title} <ChevronRight /> {subItem.title}
                  </CommandItem>
                ))
              })}
            </CommandGroup>
          ))}
          <CommandSeparator />
          <CommandGroup heading='Theme'>
            <CommandItem onSelect={() => runCommand(() => setTheme('light'))}>
              <Sun /> <span>Light</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('dark'))}>
              <Moon className='scale-90' />
              <span>Dark</span>
            </CommandItem>
            <CommandItem onSelect={() => runCommand(() => setTheme('system'))}>
              <Laptop />
              <span>System</span>
            </CommandItem>
          </CommandGroup>
        </ScrollArea>
      </CommandList>
    </CommandDialog>
  )
}
