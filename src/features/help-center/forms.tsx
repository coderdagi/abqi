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
import { useI18n } from '@/lib/i18n'
import { HelpContact } from '@/components/help-contact'
import { Textarea } from '@/components/ui/textarea'
import { supabase } from '@/lib/supabase'
import { reportKindLabels, reportKinds } from './data'

function reportFormSchema(minMessage: string) {
  return z.object({
    kind: z.enum(reportKinds),
    message: z.string().min(10, minMessage),
  })
}

type ReportFormValues = z.infer<ReturnType<typeof reportFormSchema>>

export function ReportForm() {
  const { t } = useI18n()
  const form = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema(t('help.min_chars'))),
    defaultValues: { kind: 'problem', message: '' },
  })

  async function onSubmit(data: ReportFormValues) {
    // Real in-app queue: admin/owner are notified (bot DM + in-app) at once.
    const { error } = await supabase.rpc('submit_report', {
      p_kind: data.kind,
      p_message: data.message,
    })
    if (!error) {
      toast.success(t('help.report_toast'))
      form.reset({ kind: data.kind, message: '' })
      return
    }
    // Fallback (e.g. signed out): pre-filled email to the monitored inbox.
    const subject =
      data.kind === 'safety'
        ? 'Abqi safety report'
        : 'Abqi report: ' + reportKindLabels[data.kind]
    const body =
      data.message +
      '\n\n---\nSent from the Abqi help center. Please include your booking number and the teacher name if relevant.'
    window.location.href =
      'mailto:help@abqi.et?subject=' +
      encodeURIComponent(subject) +
      '&body=' +
      encodeURIComponent(body)
    toast.info(t('help.report_toast'))
  }

  return (
    <Card className='gap-4'>
      <CardHeader className='gap-1.5'>
        <CardTitle className='flex items-center gap-2 text-base'>
          <Flag className='size-4 shrink-0 text-teal' /> {t('help.report_title')}
        </CardTitle>
        <CardDescription>
          {t('help.report_desc')}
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
                  <FormLabel>{t('help.report_about')}</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger
                        className='w-full'
                        aria-label={t('help.report_kind_aria')}
                      >
                        <SelectValue placeholder={t('help.choose_kind')} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {reportKinds.map((kind) => (
                        <SelectItem key={kind} value={kind}>
                          {t(`help.kind_${kind}`)}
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
                  <FormLabel>{t('help.what_happened')}</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={t('help.report_ph')}
                      className='min-h-28 resize-none'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' className='min-h-11 w-full sm:w-auto'>
              {t('help.email_report')}
            </Button>
            <HelpContact className='justify-start' />
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}

function feedbackFormSchema(minMessage: string) {
  return z.object({
    message: z.string().min(10, minMessage),
  })
}

type FeedbackFormValues = z.infer<ReturnType<typeof feedbackFormSchema>>

export function FeedbackForm() {
  const { t } = useI18n()
  const form = useForm<FeedbackFormValues>({
    resolver: zodResolver(feedbackFormSchema(t('help.min_chars'))),
    defaultValues: { message: '' },
  })

  function onSubmit(data: FeedbackFormValues) {
    window.location.href =
      'mailto:help@abqi.et?subject=' +
      encodeURIComponent('Abqi feedback') +
      '&body=' +
      encodeURIComponent(data.message)
    toast.info(t('help.feedback_toast'))
  }

  return (
    <Card className='gap-4'>
      <CardHeader className='gap-1.5'>
        <CardTitle className='flex items-center gap-2 text-base'>
          <MessageSquare className='size-4 shrink-0 text-teal' /> {t('help.feedback_title')}
        </CardTitle>
        <CardDescription>
          {t('help.feedback_desc')}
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
                  <FormLabel>{t('help.your_feedback')}</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={t('help.feedback_ph')}
                      className='min-h-28 resize-none'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <Button type='submit' className='min-h-11 w-full sm:w-auto'>
              {t('help.email_feedback')}
            </Button>
            <HelpContact className='justify-start' />
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
