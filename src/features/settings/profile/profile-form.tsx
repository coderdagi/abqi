import { useEffect } from 'react'
import { z } from 'zod'
import { useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { fetchMe, patchMe } from '@/lib/me'
import { mutate } from '@/lib/mutate'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

const profileFormSchema = z.object({
  username: z
    .string('Please enter your username.')
    .min(2, 'Username must be at least 2 characters.')
    .max(30, 'Username must not be longer than 30 characters.'),
  email: z.email({
    error: (iss) =>
      iss.input === undefined
        ? 'Please select an email to display.'
        : undefined,
  }),
  bio: z.string().max(160),
  urls: z
    .array(
      z.object({
        value: z.url('Please enter a valid URL.'),
      })
    )
    .optional(),
})

type ProfileFormValues = z.infer<typeof profileFormSchema>

const defaultValues: Partial<ProfileFormValues> = {
  username: '',
  email: '',
  bio: '',
  urls: [],
}

export function ProfileForm() {
  const authEmail = useAuthStore((s) => s.auth.user?.email)
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues,
    mode: 'onChange',
  })

  const { fields, append } = useFieldArray({
    name: 'urls',
    control: form.control,
  })

  useEffect(() => {
    if (!authEmail) return
    let cancelled = false
    fetchMe(authEmail)
      .then((me) => {
        if (cancelled) return
        const profile = (me.prefs.profile ?? {}) as {
          username?: string
          bio?: string
          urls?: string[]
        }
        const urls = Array.isArray(profile.urls)
          ? profile.urls
              .filter((u): u is string => typeof u === 'string' && !!u)
              .map((value) => ({ value }))
          : []
        form.reset({
          username: profile.username ?? me.email.split('@')[0],
          email: me.email,
          bio: profile.bio ?? '',
          urls,
        })
      })
      .catch(() => {
        // Offline preview — keep local values, fill the email we know.
        if (!cancelled && authEmail) {
          form.setValue('email', authEmail)
          if (!form.getValues('username')) {
            form.setValue('username', authEmail.split('@')[0])
          }
        }
      })
    return () => {
      cancelled = true
    }
  }, [authEmail, form])

  function onSubmit(data: ProfileFormValues) {
    mutate(
      () =>
        patchMe(
          {
            prefs: {
              profile: {
                username: data.username,
                bio: data.bio,
                urls: (data.urls ?? []).map((u) => u.value).filter((v) => !!v),
              },
            },
          },
          authEmail
        ),
      () => toast.success('Profile updated (preview)')
    )
      .then((result) => {
        if (result) toast.success('Profile updated')
      })
      .catch(() => toast.error('Could not update your profile'))
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <FormField
          control={form.control}
          name='username'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Username</FormLabel>
              <FormControl>
                <Input placeholder='e.g. hana' {...field} />
              </FormControl>
              <FormDescription>
                This is your public display name on Abki. It can be your real
                name or a pseudonym.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='email'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input type='email' readOnly disabled {...field} />
              </FormControl>
              <FormDescription>
                This is the email you signed in with. Contact support to change
                it.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='bio'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Bio</FormLabel>
              <FormControl>
                <Textarea
                  placeholder='Tell us a little bit about yourself'
                  className='resize-none'
                  {...field}
                />
              </FormControl>
              <FormDescription>
                A short introduction shown on your profile.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <div>
          {fields.map((field, index) => (
            <FormField
              control={form.control}
              key={field.id}
              name={`urls.${index}.value`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className={cn(index !== 0 && 'sr-only')}>
                    URLs
                  </FormLabel>
                  <FormDescription className={cn(index !== 0 && 'sr-only')}>
                    Add links to your website, blog, or social media profiles.
                  </FormDescription>
                  <FormControl className={cn(index !== 0 && 'mt-1.5')}>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='mt-2'
            onClick={() => append({ value: '' })}
          >
            Add URL
          </Button>
        </div>
        <Button type='submit'>Update profile</Button>
      </form>
    </Form>
  )
}
