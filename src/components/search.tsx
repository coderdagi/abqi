import { SearchIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSearch } from '@/context/search-provider'
import { Button } from './ui/button'

export function Search({
  className = '',
  placeholder = 'Search',
  ...props
}: React.ComponentProps<'button'> & { placeholder?: string }) {
  const { setOpen } = useSearch()
  return (
    <Button
      {...props}
      variant='outline'
      className={cn(
        'group relative h-11 w-full flex-1 justify-start rounded-full border-border/70 bg-card/60 text-sm font-normal text-muted-foreground shadow-soft hover:bg-accent sm:h-10 sm:w-44 sm:pe-14 md:flex-none lg:w-56 xl:w-72',
        className
      )}
      aria-keyshortcuts='Meta+K Control+K'
      onClick={() => setOpen(true)}
    >
      <SearchIcon
        aria-hidden='true'
        className='absolute inset-s-3.5 top-1/2 -translate-y-1/2'
        size={16}
      />
      <span className='ms-5'>{placeholder}</span>
      <kbd className='pointer-events-none absolute inset-e-1.5 top-1/2 hidden h-6 -translate-y-1/2 items-center gap-1 rounded-full border border-border/70 bg-muted px-2 font-mono text-[10px] font-medium opacity-100 select-none group-hover:bg-accent sm:flex'>
        <span className='text-xs'>⌘</span>K
      </kbd>
    </Button>
  )
}
