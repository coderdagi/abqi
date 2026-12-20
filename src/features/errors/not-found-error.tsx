import { useNavigate, useRouter } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

export function NotFoundError() {
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className='aurora grid min-h-svh place-items-center px-6'>
      <div className='glass-panel flex w-full max-w-md flex-col items-center rounded-[1.75rem] p-8 text-center'>
        <img
          src='/images/brand/empty-state.webp'
          alt=''
          aria-hidden
          className='w-40 rounded-[1.5rem]'
        />
        <h1 className='font-display mt-5 text-[4rem] leading-none font-semibold tracking-tight text-gradient'>
          404
        </h1>
        <span className='mt-2 font-medium'>Oops! Page not found</span>
        <p className='mt-1 text-sm leading-6 text-muted-foreground'>
          The page you are looking for does not exist or may have been removed.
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
