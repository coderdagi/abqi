import { useEffect, useRef } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  comfortDescriptions,
  comfortLabels,
  comfortLevels,
  type ComfortLevel,
} from '@/config/comfort-levels'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { useI18n } from '@/lib/i18n'
import { fetchMe, savePrefsPatch } from '@/lib/me'
import { mutate } from '@/lib/mutate'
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
  const { lang, t } = useI18n()
  const authEmail = useAuthStore((s) => s.auth.user?.email)
  const lastLang = useRef(lang)

  function tr(key: string, fallback: string) {
    const value = t(key)
    return value === key ? fallback : value
  }

  const defaultValues: Partial<DisplayFormValues> = { comfort }

  const form = useForm<DisplayFormValues>({
    resolver: zodResolver(displayFormSchema),
    defaultValues,
  })

  useEffect(() => {
    if (!authEmail) return
    let cancelled = false
    fetchMe(authEmail)
      .then((me) => {
        if (cancelled) return
        const display = me.prefs.display as { comfort?: string } | undefined
        if (
          display &&
          comfortLevels.includes(display.comfort as ComfortLevel)
        ) {
          form.reset({ comfort: display.comfort as ComfortLevel })
        }
      })
      .catch(() => {
        // Offline preview — keep defaults.
      })
    return () => {
      cancelled = true
    }
  }, [authEmail, form])

  // Persist language switches immediately (the switcher updates the UI).
  useEffect(() => {
    if (lastLang.current === lang) return
    lastLang.current = lang
    if (!authEmail) return
    savePrefsPatch({ language: lang }, authEmail).catch(() => {
      // Offline preview — the language still applies locally.
    })
  }, [lang, authEmail])

  function onSubmit(data: DisplayFormValues) {
    if (data.comfort !== comfort) setComfort(data.comfort)
    mutate(
      () => savePrefsPatch({ display: data, language: lang }, authEmail),
      () => toast.success('Display updated (preview)')
    )
      .then((result) => {
        if (result) toast.success('Display updated')
      })
      .catch(() => toast.error('Could not save display settings'))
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
          <LanguageSwitcher variant='pills' />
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
