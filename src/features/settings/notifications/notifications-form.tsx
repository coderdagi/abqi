import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { toast } from 'sonner'
import { fetchMe, savePrefs } from '@/lib/me'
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
})
type Values = z.infer<typeof schema>
const defaultValues: Values = { booking_updates: true, payment_updates: true }

export function NotificationsForm() {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues,
  })

  useEffect(() => {
    let cancelled = false
    fetchMe()
      .then((me) => {
        if (cancelled) return
        const saved = me.prefs.notifications
        if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
          const s = saved as Partial<Values>
          form.reset({
            booking_updates: s.booking_updates !== false,
            payment_updates: s.payment_updates !== false,
          })
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [form])

  function onSubmit(data: Values) {
    savePrefs('notifications', data)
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
      name: 'payment_updates' as const,
      label: 'Payment updates',
      desc: 'In-app notices when an admin approves or rejects a payment reference.',
    },
  ]

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <div className='rounded-lg border p-4 text-sm text-muted-foreground'>
          Abqi notifications are <strong>in-app only</strong> today — they
          appear under{' '}
          <Link to='/notifications' className='font-medium text-brand underline-offset-4 hover:underline'>
            Notifications
          </Link>{' '}
          in Abqi. Abqi does not send email, SMS or push notifications yet,
          and there is no in-app chat. Turning a type off hides those
          notices in the app; your bookings and payments themselves are
          unchanged.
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
