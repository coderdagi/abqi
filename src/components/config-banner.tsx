import { useI18n } from '@/lib/i18n'
import { DEMO_MODE, SUPABASE_CONFIGURED } from '@/lib/runtime-config'

/**
 * Boot/config banner: visible whenever the build is missing its Supabase
 * configuration (sign-in/bookings cannot work) or demo mode is on (seed
 * data may be shown and is labeled as such). Renders nothing in a correctly
 * configured production build.
 */
export function ConfigBanner() {
  const { t } = useI18n()
  if (SUPABASE_CONFIGURED && !DEMO_MODE) return null
  return (
    <div role='alert' className='relative z-50 text-center text-sm font-medium'>
      {!SUPABASE_CONFIGURED && (
        <p className='bg-destructive px-4 py-2 text-white'>
          {t('phase3.config_missing')}
        </p>
      )}
      {DEMO_MODE && (
        <p className='bg-warning px-4 py-2 text-black'>{t('phase3.demo_mode')}</p>
      )}
    </div>
  )
}
