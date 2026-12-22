import { cn } from '@/lib/utils'

type ContentSectionProps = {
  title: string
  desc: string
  children: React.JSX.Element
  wide?: boolean
}

export function ContentSection({
  title,
  desc,
  children,
  wide = false,
}: ContentSectionProps) {
  return (
    <section className='flex flex-1 flex-col'>
      <div className='flex-none rounded-[1.35rem] border border-border/60 bg-card/70 px-5 py-4 shadow-soft backdrop-blur'>
        <h3 className='font-display text-lg leading-tight font-semibold tracking-tight'>
          {title}
        </h3>
        <p className='mt-1 text-sm text-muted-foreground'>{desc}</p>
      </div>
      <div className='faded-bottom mt-4 h-full w-full overflow-y-auto scroll-smooth pe-4 pb-12'>
        <div
          className={cn('-mx-1 px-1.5', wide ? 'lg:max-w-5xl' : 'lg:max-w-xl')}
        >
          {children}
        </div>
      </div>
    </section>
  )
}
