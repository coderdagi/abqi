import { useEffect } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { ChevronDownIcon } from '@radix-ui/react-icons'
import { zodResolver } from '@hookform/resolvers/zod'
import { fonts } from '@/config/fonts'
import { toast } from 'sonner'
import { fetchMe, savePrefs } from '@/lib/me'
import { cn } from '@/lib/utils'
import { useFont } from '@/context/font-provider'
import { useTheme } from '@/context/theme-provider'
import { Button, buttonVariants } from '@/components/ui/button'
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

const appearanceFormSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']),
  font: z.enum(fonts),
})

type AppearanceFormValues = z.infer<typeof appearanceFormSchema>

export function AppearanceForm() {
  const { font, setFont } = useFont()
  const { theme, setTheme } = useTheme()

  // This can come from your database or API.
  const defaultValues: Partial<AppearanceFormValues> = {
    theme,
    font,
  }

  const form = useForm<AppearanceFormValues>({
    resolver: zodResolver(appearanceFormSchema),
    defaultValues,
  })

  useEffect(() => {
    let cancelled = false
    fetchMe()
      .then((me) => {
        if (cancelled) return
        const appearance = me.prefs.appearance as
          { theme?: string; font?: string } | undefined
        const nextTheme =
          appearance?.theme === 'light' ||
          appearance?.theme === 'dark' ||
          appearance?.theme === 'system'
            ? appearance.theme
            : undefined
        const nextFont =
          typeof appearance?.font === 'string' &&
          fonts.includes(appearance.font as (typeof fonts)[number])
            ? (appearance.font as (typeof fonts)[number])
            : undefined
        if (nextTheme || nextFont) {
          form.reset({
            theme: nextTheme ?? form.getValues('theme'),
            font: nextFont ?? form.getValues('font'),
          })
        }
      })
      .catch(() => {
        // Offline preview — keep defaults.
      })
    return () => {
      cancelled = true
    }
  }, [form])

  function onSubmit(data: AppearanceFormValues) {
    if (data.font != font) setFont(data.font)
    if (data.theme != theme) setTheme(data.theme)

    savePrefs('appearance', data)
      .then(() => toast.success('Appearance updated'))
      .catch(() => toast.error('Could not save appearance settings'))
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-8'>
        <FormField
          control={form.control}
          name='font'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Font</FormLabel>
              <div className='relative w-max'>
                <FormControl>
                  <select
                    className={cn(
                      buttonVariants({ variant: 'outline' }),
                      'w-50 appearance-none font-normal capitalize',
                      'dark:bg-background dark:hover:bg-background'
                    )}
                    {...field}
                  >
                    {fonts.map((font) => (
                      <option key={font} value={font}>
                        {font}
                      </option>
                    ))}
                  </select>
                </FormControl>
                <ChevronDownIcon className='absolute inset-e-3 top-2.5 h-4 w-4 opacity-50' />
              </div>
              <FormDescription className='font-manrope'>
                Set the font you want to use in the dashboard.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='theme'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Theme</FormLabel>
              <FormDescription>
                Select the theme for the dashboard.
              </FormDescription>
              <FormMessage />
              <RadioGroup
                onValueChange={field.onChange}
                defaultValue={field.value}
                className='grid max-w-lg grid-cols-3 gap-3 pt-2 sm:gap-4'
              >
                <FormItem>
                  <FormLabel className='[&:has([data-state=checked])>div]:border-brand [&:has([data-state=checked])>div]:shadow-neon'>
                    <FormControl>
                      <RadioGroupItem value='light' className='sr-only' />
                    </FormControl>
                    <div className='items-center rounded-[1.25rem] border-2 border-border/60 bg-[#f4f1ea] p-1.5 transition-colors hover:border-brand/40'>
                      <div className='space-y-2 rounded-2xl bg-[#efeae1] p-2'>
                        <div className='space-y-2 rounded-xl bg-[#fffdf9] p-2 shadow-xs'>
                          <div className='h-2 w-20 rounded-full bg-[#e3ddd1]' />
                          <div className='h-2 w-25 rounded-full bg-[#e3ddd1]' />
                        </div>
                        <div className='flex items-center space-x-2 rounded-xl bg-[#fffdf9] p-2 shadow-xs'>
                          <div className='size-4 rounded-full bg-[#e3ddd1]' />
                          <div className='h-2 w-25 rounded-full bg-[#e3ddd1]' />
                        </div>
                        <div className='flex items-center space-x-2 rounded-xl bg-[#fffdf9] p-2 shadow-xs'>
                          <div className='size-4 rounded-full bg-[#e3ddd1]' />
                          <div className='h-2 w-25 rounded-full bg-[#e3ddd1]' />
                        </div>
                      </div>
                    </div>
                    <span className='block w-full p-2 text-center text-sm font-medium'>
                      Light
                    </span>
                  </FormLabel>
                </FormItem>
                <FormItem>
                  <FormLabel className='[&:has([data-state=checked])>div]:border-brand [&:has([data-state=checked])>div]:shadow-neon'>
                    <FormControl>
                      <RadioGroupItem value='dark' className='sr-only' />
                    </FormControl>
                    <div className='items-center rounded-[1.25rem] border-2 border-border/60 bg-[#121218] p-1.5 transition-colors hover:border-brand/40'>
                      <div className='space-y-2 rounded-2xl bg-[#16161e] p-2'>
                        <div className='space-y-2 rounded-xl bg-[#24242f] p-2 shadow-xs'>
                          <div className='h-2 w-20 rounded-full bg-[#4a4a5a]' />
                          <div className='h-2 w-25 rounded-full bg-[#4a4a5a]' />
                        </div>
                        <div className='flex items-center space-x-2 rounded-xl bg-[#24242f] p-2 shadow-xs'>
                          <div className='size-4 rounded-full bg-[#4a4a5a]' />
                          <div className='h-2 w-25 rounded-full bg-[#4a4a5a]' />
                        </div>
                        <div className='flex items-center space-x-2 rounded-xl bg-[#24242f] p-2 shadow-xs'>
                          <div className='size-4 rounded-full bg-[#4a4a5a]' />
                          <div className='h-2 w-25 rounded-full bg-[#4a4a5a]' />
                        </div>
                      </div>
                    </div>
                    <span className='block w-full p-2 text-center text-sm font-medium'>
                      Dark
                    </span>
                  </FormLabel>
                </FormItem>
                <FormItem>
                  <FormLabel className='[&:has([data-state=checked])>div]:border-brand [&:has([data-state=checked])>div]:shadow-neon'>
                    <FormControl>
                      <RadioGroupItem value='system' className='sr-only' />
                    </FormControl>
                    <div className='items-center overflow-hidden rounded-[1.25rem] border-2 border-border/60 p-1.5 transition-colors hover:border-brand/40'>
                      <div className='grid grid-cols-2 overflow-hidden rounded-2xl'>
                        <div className='space-y-2 bg-[#efeae1] p-2'>
                          <div className='h-2 w-10 rounded-full bg-[#e3ddd1]' />
                          <div className='h-2 w-12 rounded-full bg-[#e3ddd1]' />
                          <div className='size-4 rounded-full bg-[#e3ddd1]' />
                        </div>
                        <div className='space-y-2 bg-[#16161e] p-2'>
                          <div className='h-2 w-10 rounded-full bg-[#4a4a5a]' />
                          <div className='h-2 w-12 rounded-full bg-[#4a4a5a]' />
                          <div className='size-4 rounded-full bg-[#4a4a5a]' />
                        </div>
                      </div>
                    </div>
                    <span className='block w-full p-2 text-center text-sm font-medium'>
                      System
                    </span>
                  </FormLabel>
                </FormItem>
              </RadioGroup>
            </FormItem>
          )}
        />

        <Button type='submit'>Update preferences</Button>
      </form>
    </Form>
  )
}
