'use client'

import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useUsers } from './users-provider'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { type User } from '../data/schema'

type UserDeleteDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentRow: User
}

export function UsersDeleteDialog({
  open,
  onOpenChange,
  currentRow,
}: UserDeleteDialogProps) {
  const [value, setValue] = useState('')
  const { bumpRefresh } = useUsers()

  const handleDelete = async () => {
    if (value.trim() !== currentRow.username) return
    if (currentRow.role === 'owner') {
      toast.error('The owner account cannot be disabled or deleted')
      return
    }
    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: { action: 'disable', user_id: currentRow.id },
    })
    if (error || (data as { error?: string })?.error) {
      toast.error('Could not disable this user')
      return
    }
    toast.success('User disabled')
    bumpRefresh()
    onOpenChange(false)
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      form='users-delete-form'
      disabled={value.trim() !== currentRow.username}
      title={
        <span className='text-destructive'>
          <AlertTriangle
            className='me-1 inline-block stroke-destructive'
            size={18}
          />{' '}
          Disable User
        </span>
      }
      desc={
        <form
          id='users-delete-form'
          onSubmit={(e) => {
            e.preventDefault()
            handleDelete()
          }}
          className='space-y-4'
        >
          <p className='mb-2'>
            Are you sure you want to disable{' '}
            <span className='font-bold'>{currentRow.username}</span>?
            <br />
            This will block sign-in for the user with the role of{' '}
            <span className='font-bold'>
              {currentRow.role.toUpperCase()}
            </span>{' '}
            An admin can re-enable them later.
          </p>

          <Label className='my-2'>
            Username:
            <Input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder='Enter username to confirm.'
              autoFocus
            />
          </Label>

          <Alert variant='destructive'>
            <AlertTitle>Warning!</AlertTitle>
            <AlertDescription>
              The owner account can never be disabled.
            </AlertDescription>
          </Alert>
        </form>
      }
      confirmText='Disable'
      destructive
    />
  )
}
