import { Telescope } from 'lucide-react'

export function ComingSoon() {
  return (
    <div className='aurora grid min-h-svh place-items-center px-6'>
      <div className='glass-panel w-full max-w-md rounded-[1.75rem] p-8 text-center'>
        <img
          src='/images/brand/empty-state.webp'
          alt=''
          aria-hidden
          className='mx-auto w-40 rounded-[1.5rem]'
        />
        <p className='mt-5 inline-flex items-center gap-2 rounded-full bg-tint-lilac px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] uppercase text-brand'>
          <Telescope className='size-3.5' /> Coming soon
        </p>
        <h1 className='font-display mt-3 text-3xl font-semibold tracking-tight'>
          We are still building this page
        </h1>
        <p className='mt-2 text-sm leading-6 text-muted-foreground'>
          Stay tuned — new learning tools land here soon.
        </p>
      </div>
    </div>
  )
}
