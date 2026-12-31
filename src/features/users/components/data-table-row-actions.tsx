import { useState } from 'react'
import { DotsHorizontalIcon } from '@radix-ui/react-icons'
import { type Row } from '@tanstack/react-table'
import { Eye, ShieldCheck, ShieldOff, Trash2, UserPen } from 'lucide-react'
import { toast } from 'sonner'
import { currentUserIsOwner } from '@/lib/current-user'
import { ownerSetAdmin } from '@/lib/roles'
import { signInAs } from '@/lib/impersonation'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { type User } from '../data/schema'
import { useUsers } from './users-provider'

type DataTableRowActionsProps = {
  row?: Row<User>
  /** Mobile card list passes the user directly (no table row). */
  user?: User
}

export function DataTableRowActions({ row, user }: DataTableRowActionsProps) {
  const { setOpen, setCurrentRow, bumpRefresh } = useUsers()
  const [busy, setBusy] = useState(false)
  const target = user ?? row!.original
  const isAdmin =
    target.role === 'admin' || (target.roles?.includes('admin') ?? false)
  // Only the one fixed owner may grant/remove Admin, and never on the
  // owner row itself (server enforces this too via owner_set_admin).
  const canManageAdmin = currentUserIsOwner() && target.role !== 'owner'

  async function toggleAdmin() {
    setBusy(true)
    try {
      await ownerSetAdmin(target.id, !isAdmin)
      toast.success(
        isAdmin
          ? `Admin removed from ${target.firstName || target.username}`
          : `${target.firstName || target.username} is now an Admin`
      )
      bumpRefresh()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Could not update Admin role'
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            variant='ghost'
            className='flex h-8 w-8 p-0 data-[state=open]:bg-muted'
          >
            <DotsHorizontalIcon className='h-4 w-4' />
            <span className='sr-only'>Open menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-40'>
          <DropdownMenuItem
            onClick={() => {
              setCurrentRow(target)
              setOpen('edit')
            }}
          >
            Edit
            <DropdownMenuShortcut>
              <UserPen size={16} />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          {currentUserIsOwner() && target.role !== 'owner' && (
            <DropdownMenuItem disabled={busy} onClick={() => { setBusy(true); signInAs(target.id).catch((e)=>{toast.error(e instanceof Error?e.message:'Could not sign in as user');setBusy(false)}) }}>
              Sign in as
              <DropdownMenuShortcut><Eye size={16} /></DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
          {canManageAdmin && (
            <DropdownMenuItem disabled={busy} onClick={() => void toggleAdmin()}>
              {isAdmin ? 'Remove Admin' : 'Grant Admin'}
              <DropdownMenuShortcut>
                {isAdmin ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}
              </DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
          {target.role !== 'owner' && (<>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              setCurrentRow(target)
              setOpen('delete')
            }}
            className='text-red-500!'
          >
            Disable
            <DropdownMenuShortcut>
              <Trash2 size={16} />
            </DropdownMenuShortcut>
          </DropdownMenuItem>
          </>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
