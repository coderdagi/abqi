import { useState } from 'react'
import { Eye, LogOut } from 'lucide-react'
import { exitImpersonation, getImpersonation } from '@/lib/impersonation'

export function ImpersonationBanner() {
  const [imp] = useState(getImpersonation)
  if (!imp) return null
  return (
    <div className='sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-500 px-4 py-2 text-center text-sm font-medium text-black'>
      <Eye className='h-4 w-4 shrink-0' />
      <span>
        Viewing as {imp.name} ({imp.role})
        {imp.wasDisabled ? ' — disabled account, re-disabled on exit' : ''}
        {imp.expired ? ' — session expired' : ''} — payment &amp;
        verification decisions blocked
      </span>
      <button
        onClick={() => void exitImpersonation()}
        className='inline-flex min-h-8 items-center gap-1 rounded bg-black px-3 py-1 text-white'
      >
        <LogOut className='h-3.5 w-3.5' />
        Exit
      </button>
    </div>
  )
}
