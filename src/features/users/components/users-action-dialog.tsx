'use client'

import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { useUsers } from './users-provider'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { SelectDropdown } from '@/components/select-dropdown'
import { assignableRoles } from '../data/data'
import { type User } from '../data/schema'

const formSchema = z
  .object({
    firstName: z.string().min(1, 'First Name is required.'),
    lastName: z.string().optional().default(''),
    username: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,31}$/, 'Username: 3-32 letters, numbers, . _ -'),
    phoneNumber: z.string().optional().default(''),
    email: z.string().optional().default(''),
    role: z.string().min(1, 'Role is required.'),
    isEdit: z.boolean(),
  })
type UserForm = z.infer<typeof formSchema>

type UserActionDialogProps = {
  currentRow?: User
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function UsersActionDialog({
  currentRow,
  open,
  onOpenChange,
}: UserActionDialogProps) {
  const isEdit = !!currentRow
  // The owner is one fixed account: its role can never be edited.
  const isOwnerRow = currentRow?.role === 'owner'
  const form = useForm<UserForm>({
    resolver: zodResolver(formSchema),
    defaultValues: isEdit
      ? {
          ...currentRow,
                      isEdit,
        }
      : {
          firstName: '',
          lastName: '',
          username: '',
          email: '',
          role: '',
          phoneNumber: '',
                      isEdit,
        },
  })

  const { bumpRefresh } = useUsers()
  const [busy, setBusy] = useState(false)
  const [creds, setCreds] = useState<{ username: string; temporary_password: string } | null>(null)

  const onSubmit = async (values: UserForm) => {
    setBusy(true)
    try {
      if (isEdit && currentRow) {
        const patch: Record<string, unknown> = {
          name: `${values.firstName} ${values.lastName}`.trim(),
          phone: values.phoneNumber || null,
        }
        if (!isOwnerRow) patch.role = values.role
        const { error } = await supabase.from('profiles').update(patch).eq('id', currentRow.id)
        if (error) throw new Error(error.message)
        toast.success('User updated')
        bumpRefresh()
        onOpenChange(false)
      } else {
        if (!['learner', 'parent', 'teacher'].includes(values.role)) {
          toast.error('Role must be Student, Parent or Teacher. Admins are granted by the owner only.')
          return
        }
        const { data, error } = await supabase.functions.invoke('admin-create-user', {
          body: {
            action: 'create',
            name: `${values.firstName} ${values.lastName}`.trim(),
            username: values.username.trim().toLowerCase(),
            role: values.role,
            phone: values.phoneNumber || undefined,
          },
        })
        if (error) {
          let msg = ''
          const ctx = (error as { context?: Response }).context
          if (ctx) { try { msg = ((await ctx.clone().json()) as { error?: string }).error ?? '' } catch { /* ignore */ } }
          throw new Error(msg || 'Could not create account')
        }
        const r = data as { username: string; temporary_password: string }
        setCreds({ username: r.username, temporary_password: r.temporary_password })
        toast.success('Account created — password shown once below')
        bumpRefresh()
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed')
    } finally {
      setBusy(false)
    }
  }


  return (
    <Dialog
      open={open}
      onOpenChange={(state) => {
        form.reset()
        onOpenChange(state)
      }}
    >
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader className='text-start'>
          <DialogTitle>{isEdit ? 'Edit User' : 'Add New User'}</DialogTitle>
          <DialogDescription>
            {isEdit ? 'Update the user here.' : 'Creates a real account. A temporary password is generated and shown once — give it to the user.'}
          </DialogDescription>
        </DialogHeader>
        <div className='h-105 w-[calc(100%+0.75rem)] overflow-y-auto py-1 pe-3'>
          <Form {...form}>
            <form
              id='user-form'
              onSubmit={form.handleSubmit(onSubmit)}
              className='space-y-4 px-0.5'
            >
              <FormField
                control={form.control}
                name='firstName'
                render={({ field }) => (
                  <FormItem className='grid grid-cols-6 items-center space-y-0 gap-x-4 gap-y-1'>
                    <FormLabel className='col-span-2 text-end'>
                      First Name
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder='John'
                        className='col-span-4'
                        autoComplete='off'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className='col-span-4 col-start-3' />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='lastName'
                render={({ field }) => (
                  <FormItem className='grid grid-cols-6 items-center space-y-0 gap-x-4 gap-y-1'>
                    <FormLabel className='col-span-2 text-end'>
                      Last Name
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder='Doe'
                        className='col-span-4'
                        autoComplete='off'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className='col-span-4 col-start-3' />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='username'
                render={({ field }) => (
                  <FormItem className='grid grid-cols-6 items-center space-y-0 gap-x-4 gap-y-1'>
                    <FormLabel className='col-span-2 text-end'>
                      Username
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder='abebe.k'
                        disabled={isEdit}
                        className='col-span-4'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className='col-span-4 col-start-3' />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='phoneNumber'
                render={({ field }) => (
                  <FormItem className='grid grid-cols-6 items-center space-y-0 gap-x-4 gap-y-1'>
                    <FormLabel className='col-span-2 text-end'>
                      Phone Number
                    </FormLabel>
                    <FormControl>
                      <Input
                        placeholder='+123456789'
                        className='col-span-4'
                        {...field}
                      />
                    </FormControl>
                    <FormMessage className='col-span-4 col-start-3' />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name='role'
                render={({ field }) => (
                  <FormItem className='grid grid-cols-6 items-center space-y-0 gap-x-4 gap-y-1'>
                    <FormLabel className='col-span-2 text-end'>Role</FormLabel>
                    {isOwnerRow ? (
                      <p className='col-span-4 text-sm text-muted-foreground'>
                        Owner — one fixed account, role cannot be changed
                      </p>
                    ) : (
                      <SelectDropdown
                        defaultValue={field.value}
                        onValueChange={field.onChange}
                        placeholder='Select a role'
                        className='col-span-4'
                        items={(isEdit ? assignableRoles : assignableRoles.filter((r) => ['learner','parent','teacher'].includes(r.value))).map(({ label, value }) => ({
                          label,
                          value,
                        }))}
                      />
                    )}
                    <FormMessage className='col-span-4 col-start-3' />
                  </FormItem>
                )}
              />
            </form>
          </Form>
        </div>
        {creds && (
          <div className='rounded-2xl border border-warning/40 bg-warning/5 p-4 text-sm'>
            <p className='font-medium'>Give these credentials — password shown once:</p>
            <p className='mt-2'>Username: <code className='font-semibold'>{creds.username}</code></p>
            <p>Temporary password: <code className='font-semibold'>{creds.temporary_password}</code></p>
            <Button size='sm' variant='outline' className='mt-3' onClick={() => {
              navigator.clipboard.writeText(`Abqi login\nUsername: ${creds.username}\nTemporary password: ${creds.temporary_password}\nSite: https://abqi.org.et/sign-in`)
              toast.success('Copied')
            }}>Copy credentials</Button>
          </div>
        )}
        <DialogFooter>
          {creds ? (
            <Button onClick={() => { setCreds(null); form.reset(); onOpenChange(false) }}>Done</Button>
          ) : (
            <Button type='submit' form='user-form' disabled={busy}>
              {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Create account'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
