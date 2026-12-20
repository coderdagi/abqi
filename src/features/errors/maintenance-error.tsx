import { Button } from '@/components/ui/button'

export function MaintenanceError() {
  return (
    <div className='aurora grid min-h-svh place-items-center px-6'>
      <div className='flex w-full max-w-md flex-col items-center rounded-[1.75rem] p-8 text-center glass-panel'>
        <img
          src='/images/brand/empty-state.webp'
          alt=''
          aria-hidden
          className='w-36 rounded-[1.5rem]'
        />
        <h1 className='mt-5 text-gradient font-display text-[2.5rem] leading-none font-semibold tracking-tight'>
          Down for maintenance
        </h1>
        <span className='mt-2 font-medium'>We&apos;ll be back shortly</span>
        <p className='mt-1 text-sm leading-6 text-muted-foreground'>
          The site is down for maintenance. <br /> Please check back again
          later!
        </p>
        <div className='mt-6'>
          <Button onClick={() => window.location.reload()}>Refresh page</Button>
        </div>
      </div>
    </div>
  )
}
