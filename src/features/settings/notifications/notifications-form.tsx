import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { fetchMe, savePrefs } from '@/lib/me'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form'
import { Switch } from '@/components/ui/switch'

const schema = z.object({
  booking_updates: z.boolean(),
  payment_updates: z.boolean(),
  telegram_messages: z.boolean(),
})
type Values = z.infer<typeof schema>
const defaultValues: Values = {
  booking_updates: true,
  payment_updates: true,
  telegram_messages: true,
}

export function NotificationsForm() {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues,
  })

  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetchMe(),
      supabase.auth.getUser().then(async ({ data }) => {
        if (!data.user) return null
        const { data: profile } = await supabase
          .from('profiles')
          .select('telegram_notifications')
          .eq('id', data.user.id)
          .maybeSingle()
        return profile
      }),
    ])
      .then(([me, profile]) => {
        if (cancelled) return
        const saved = me.prefs.notifications
        const s =
          saved && typeof saved === 'object' && !Array.isArray(saved)
            ? (saved as Partial<Values>)
            : {}
        form.reset({
          booking_updates: s.booking_updates !== false,
          payment_updates: s.payment_updates !== false,
          telegram_messages: profile?.telegram_notifications !== false,
        })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [form])

  function onSubmit(data: Values) {
    const { telegram_messages, ...prefs } = data
    Promise.all([
      savePrefs('notifications', prefs),
      supabase.auth.getUser().then(async ({ data: auth }) => {
        if (!auth.user) return
        const { error } = await supabase
          .from('profiles')
          .update({ telegram_notifications: telegram_messages })
          .eq('id', auth.user.id)
        if (error) throw error
      }),
    ])
      .then(() => toast.success('Notification preferences saved'))
      .catch(() => toast.error('Could not save notification preferences'))
  }

  const rows = [
    {
      name: 'booking_updates' as const,
      label: 'Booking updates',
      desc: 'In-app notices when a booking is requested, accepted, declined or completed.',
    },
    {
      name: 'telegram_messages' as const,
      label: 'Telegram messages',
      desc: 'Get booking, payment, lesson, attendance, ad and review updates as Telegram messages from @Abqibot, in Amharic or English by your language. First open @Abqibot in Telegram and tap Start.',
    },
    {
      name: 'payment_updates' as const,
      label: 'Payment updates',
      desc: 'In-app notices when an admin approves or rejects a payment reference.',
    },
  ]

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <div className='rounded-lg border p-4 text-sm text-muted-foreground'>
          Notifications appear under{' '}
          <Link to='/notifications' className='font-medium text-brand underline-offset-4 hover:underline'>
            Notifications
          </Link>{' '}
          in Abqi, and — if you signed in with Telegram and tapped Start on{' '}
          <a
            href='https://t.me/Abqibot?startapp=settings_notifications'
            target='_blank'
            rel='noreferrer'
            className='font-medium text-brand underline-offset-4 hover:underline'
          >
            @Abqibot
          </a>{' '}
          — as Telegram messages with a button that opens Abqi inside
          Telegram. Abqi also works fully inside Telegram as a Mini App:
          open @Abqibot and tap Open Abqi. Turning a type off hides those
          notices; your bookings and payments themselves are unchanged.
        </div>
        <div className='space-y-4'>
          {rows.map((row) => (
            <FormField
              key={row.name}
              control={form.control}
              name={row.name}
              render={({ field }) => (
                <FormItem className='flex flex-row items-center justify-between rounded-lg border p-4'>
                  <div className='space-y-0.5'>
                    <FormLabel className='text-base'>{row.label}</FormLabel>
                    <FormDescription>{row.desc}</FormDescription>
                  </div>
                  <FormControl>
                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                </FormItem>
              )}
            />
          ))}
        </div>
        <Button type='submit'>Update notifications</Button>
      </form>
    </Form>
  )
}
