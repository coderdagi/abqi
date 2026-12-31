import { useState } from 'react'
import { Eye, LogOut } from 'lucide-react'
import { exitImpersonation, getImpersonation } from '@/lib/impersonation'
export function ImpersonationBanner(){
  const [imp]=useState(getImpersonation)
  if(!imp)return null
  return <div className='sticky top-0 z-50 flex items-center justify-center gap-3 bg-amber-500 px-4 py-2 text-sm font-medium text-black'>
    <Eye className='h-4 w-4'/><span>Viewing as {imp.name} ({imp.role}) — payment & verification decisions blocked</span>
    <button onClick={()=>void exitImpersonation()} className='inline-flex items-center gap-1 rounded bg-black px-3 py-1 text-white'><LogOut className='h-3.5 w-3.5'/>Exit</button>
  </div>
}
