import { type QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Outlet } from '@tanstack/react-router'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools'
import { Toaster } from '@/components/ui/sonner'
import { AuthSessionBridge } from '@/components/auth-session-bridge'
import { GroupGate } from '@/components/group-gate'
import { InstallPrompt } from '@/components/install-app'
import { NavigationProgress } from '@/components/navigation-progress'
import { SeoManager } from '@/components/seo-manager'
import { UpdatePrompt } from '@/components/update-prompt'
import { GeneralError } from '@/features/errors/general-error'
import { NotFoundError } from '@/features/errors/not-found-error'

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  component: () => {
    return (
      <>
        <SeoManager />
        <AuthSessionBridge />
        <NavigationProgress />
        <Outlet />
        <GroupGate />
        <InstallPrompt />
        <UpdatePrompt />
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
