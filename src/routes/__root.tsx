import { useEffect, useRef } from 'react'
import { type QueryClient } from '@tanstack/react-query'
import {
  createRootRouteWithContext,
  Outlet,
  useLocation,
} from '@tanstack/react-router'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import { Toaster } from '@/components/ui/sonner'
import { AuthSessionBridge } from '@/components/auth-session-bridge'
import { ConfigBanner } from '@/components/config-banner'
import { InstallPrompt } from '@/components/install-app'
import { NavigationProgress } from '@/components/navigation-progress'
import { GeneralError } from '@/features/errors/general-error'
import { NotFoundError } from '@/features/errors/not-found-error'

/**
 * Accessibility (Phase 4): move focus to the page's main landmark on
 * client-side route changes so keyboard/screen-reader users are not left
 * on a removed element. First paint is untouched. Dialogs keep Radix's
 * built-in focus trap/restore.
 */
function RouteFocus() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    const target =
      document.getElementById('content') ??
      document.querySelector<HTMLElement>('main, h1')
    if (target) {
      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1')
      }
      target.focus({ preventScroll: true })
    }
  }, [pathname])
  return null
}

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  component: () => {
    return (
      <>
        <AuthSessionBridge />
        <ConfigBanner />
        <NavigationProgress />
        <RouteFocus />
        <Outlet />
        <InstallPrompt />
        <Toaster duration={5000} />
        {import.meta.env.MODE === 'development' && (
          <>
            <ReactQueryDevtools buttonPosition='bottom-left' />
            <TanStackRouterDevtools position='bottom-right' />
          </>
        )}
      </>
    )
  },
  notFoundComponent: NotFoundError,
  errorComponent: GeneralError,
})
