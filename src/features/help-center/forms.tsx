import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Flag, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { reportKindLabels, reportKinds } from './data'

const reportFormSchema = z.object({
  kind: z.enum(reportKinds),
  message: z
    .string()
    .min(10, 'Tell us a little more (at least 10 characters).'),
})

type ReportFormValues = z.infer<typeof reportFormSchema>

export function ReportForm() {
  const form = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: { kind: 'problem', message: '' },
  })

  function onSubmit(data: ReportFormValues) {
    toast.success(
      data.kind === 'safety'
        ? 'Safety report received — handled the same day (preview)'
        : 'Report sent to the Abki team (preview)'
    )
    form.reset()
  }

  return (
    <Card className='gap-4'>
      <CardHeader className='gap-1.5'>
        <CardTitle className='flex items-center gap-2 text-base'>
          <Flag className='size-4 shrink-0 text-teal' /> Report a problem
        </CardTitle>
        <CardDescription>
          Tell us what went wrong. Safety concerns are handled the same day,
          everything else within two working days.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className='space-y-4'
            noValidate
          >
            <FormField
              control={form.control}
              name='kind'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>What is this about?</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger
                        className='w-full'
                        aria-label='Report kind'
                      >
                        <SelectValue placeholder='Choose a kind' />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {reportKinds.map((kind) => (
                        <SelectItem key={kind} value={kind}>
                          {reportKindLabels[kind]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name='message'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>What happened?</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder='Booking number, what you saw, and what you expected…'
                      className='min-h-28 resize-none'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' className='w-full sm:w-auto'>
              Send report
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}

const feedbackFormSchema = z.object({
  message: z
    .string()
    .min(10, 'Tell us a little more (at least 10 characters).'),
})

type FeedbackFormValues = z.infer<typeof feedbackFormSchema>

export function FeedbackForm() {
  const form = useForm<FeedbackFormValues>({
    resolver: zodResolver(feedbackFormSchema),
    defaultValues: { message: '' },
  })

  function onSubmit(_data: FeedbackFormValues) {
    toast.success('Feedback sent — thank you (preview)')
    form.reset()
  }

  return (
    <Card className='gap-4'>
      <CardHeader className='gap-1.5'>
        <CardTitle className='flex items-center gap-2 text-base'>
          <MessageSquare className='size-4 shrink-0 text-teal' /> Send feedback
        </CardTitle>
        <CardDescription>
          Ideas, praise or a feature you wish Abki had — it all goes straight to
          the product team.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className='space-y-4'
            noValidate
          >
            <FormField
              control={form.control}
              name='message'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Your feedback</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder='What should we build or improve next?'
                      className='min-h-28 resize-none'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' className='w-full sm:w-auto'>
              Send feedback
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
