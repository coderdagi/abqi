import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  comfortDescriptions,
  comfortLabels,
  comfortLevels,
} from '@/config/comfort-levels'
import { useI18n } from '@/lib/i18n'
import { showSubmittedData } from '@/lib/show-submitted-data'
import { useComfortLevel } from '@/context/comfort-provider'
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { LanguageSwitcher } from '@/components/language-switcher'

const displayFormSchema = z.object({
  comfort: z.enum(comfortLevels),
})

type DisplayFormValues = z.infer<typeof displayFormSchema>

export function DisplayForm() {
  const { comfort, setComfort } = useComfortLevel()
  const { t } = useI18n()

  function tr(key: string, fallback: string) {
    const value = t(key)
    return value === key ? fallback : value
  }

  const defaultValues: Partial<DisplayFormValues> = { comfort }

  const form = useForm<DisplayFormValues>({
    resolver: zodResolver(displayFormSchema),
    defaultValues,
  })

  function onSubmit(data: DisplayFormValues) {
    if (data.comfort !== comfort) setComfort(data.comfort)
    showSubmittedData(data)
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <div className='space-y-3'>
          <div>
            <p className='text-base font-medium'>{t('settings.language')}</p>
            <p className='text-sm text-muted-foreground'>
              {t('settings.language_desc')}
            </p>
          </div>
          <LanguageSwitcher />
        </div>
        <FormField
          control={form.control}
          name='comfort'
          render={({ field }) => (
            <FormItem className='space-y-3'>
              <div>
                <FormLabel className='text-base'>
                  {tr('settings.comfort', 'Comfort level')}
                </FormLabel>
                <FormDescription>
                  {tr(
                    'settings.comfort_desc',
                    'Choose how large body text appears across the app (18 px, 16 px or 19 px).'
                  )}
                </FormDescription>
              </div>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className='grid gap-3 sm:grid-cols-3'
                >
                  {comfortLevels.map((level) => (
                    <FormItem key={level}>
                      <FormLabel className='cursor-pointer items-start space-y-2 rounded-xl border p-4 [&:has([data-state=checked])]:border-primary [&:has([data-state=checked])]:bg-accent/40'>
                        <FormControl>
                          <RadioGroupItem value={level} />
                        </FormControl>
                        <span className='block font-medium'>
                          {tr(
                            `settings.comfort.${level}`,
                            comfortLabels[level]
                          )}
                        </span>
                        <span className='block text-sm font-normal text-muted-foreground'>
                          {comfortDescriptions[level]}
                        </span>
                      </FormLabel>
                    </FormItem>
                  ))}
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className='rounded-xl border bg-muted/40 p-4'>
          <p className='text-sm font-medium text-muted-foreground'>
            {tr('settings.preview', 'Preview')}
          </p>
          <p className='mt-2'>
            {tr(
              'settings.preview_body',
              'Abki is a tutoring and training platform in Ethiopia — online and in person. Small, steady practice makes the next lesson easier.'
            )}
          </p>
          <p className='mt-2 text-sm text-muted-foreground'>
            {tr(
              'settings.preview_secondary',
              'Secondary text at the selected comfort level.'
            )}
          </p>
        </div>
        <Button type='submit'>{tr('settings.update', 'Update display')}</Button>
      </form>
    </Form>
  )
}
