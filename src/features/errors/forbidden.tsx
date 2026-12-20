import { useNavigate, useRouter } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export function ForbiddenError() {
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className='aurora grid min-h-svh place-items-center px-6'>
      <div className='flex w-full max-w-md flex-col items-center rounded-[1.75rem] p-8 text-center glass-panel'>
        <img
          src='/images/brand/empty-state.webp'
          alt=''
          aria-hidden
          className='w-36 rounded-[1.5rem]'
        />
        <h1 className='mt-5 text-gradient font-display text-[4rem] leading-none font-semibold tracking-tight'>
          403
        </h1>
        <span className='mt-2 font-medium'>Access forbidden</span>
        <p className='mt-1 text-sm leading-6 text-muted-foreground'>
          You don&apos;t have the necessary permission <br />
          to view this resource.
        </p>
        <div className='mt-6 flex gap-3'>
          <Button variant='outline' onClick={() => history.go(-1)}>
            Go Back
          </Button>
          <Button onClick={() => navigate({ to: '/' })}>Back to Home</Button>
        </div>
      </div>
    </div>
  )
}
