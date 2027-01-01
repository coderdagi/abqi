import { Outlet, useLocation } from '@tanstack/react-router'
import { getCookie } from '@/lib/cookies'
import { cn } from '@/lib/utils'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { ImpersonationBanner } from '@/components/impersonation-banner'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { MobileBottomBar } from '@/components/mobile-bottom-bar'
import { PrefsSync } from '@/components/prefs-sync'
import { SkipToMain } from '@/components/skip-to-main'

type AuthenticatedLayoutProps = {
  children?: React.ReactNode
}

export function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const defaultOpen = getCookie('sidebar_state') !== 'false'
  const pathname = useLocation({ select: (l) => l.pathname })
  return (
    <SearchProvider>
      <LayoutProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <SkipToMain />
          <ImpersonationBanner />
          <PrefsSync />
          <AppSidebar />
          <SidebarInset
            className={cn(
              // Set content container, so we can use container queries
              '@container/content',
              'relative isolate',

              // Room for the mobile bottom bar
              'pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:pb-0',

              // If layout is fixed, set the height
              // to 100svh to prevent overflow
              'has-data-[layout=fixed]:h-svh',

              // If layout is fixed and sidebar is inset,
              // set the height to 100svh - spacing (total margins) to prevent overflow
              'peer-data-[variant=inset]:has-data-[layout=fixed]:h-[calc(100svh-(var(--spacing)*4))]'
            )}
          >
            <div
              aria-hidden
              className='pointer-events-none absolute inset-0 -z-10 app-veil'
            />
            {/* Keyed by route so each page/tab eases in (page-in). */}
            <div key={pathname} className='page-in'>
              {children ?? <Outlet />}
            </div>
            <MobileBottomBar />
          </SidebarInset>
        </SidebarProvider>
      </LayoutProvider>
    </SearchProvider>
  )
}
