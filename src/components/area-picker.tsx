import { useId } from 'react'
import {
  CUSTOM_ADDRESS_LIMITS,
  CUSTOM_AREA_VALUE,
  type CustomAddress,
} from '@/lib/custom-address'
import { useI18n } from '@/lib/i18n'
import { areas } from '@/lib/reference-data'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * Area dropdown with the preset areas plus "Other / custom address".
 * Choosing Other reveals city / sub-city / kebele / landmark inputs.
 * Only sub-city + city are ever shown publicly; the exact parts stay
 * private (see src/lib/custom-address.ts). Native select + inputs keep
 * it easy to tap on a phone.
 */
export function AreaPicker({
  label,
  selection,
  onSelectionChange,
  custom,
  onCustomChange,
  emptyLabel,
  exactFields = true,
  className,
}: {
  label: string
  /** A preset area, '' (when emptyLabel is set), or CUSTOM_AREA_VALUE. */
  selection: string
  onSelectionChange: (selection: string) => void
  custom: CustomAddress
  onCustomChange: (custom: CustomAddress) => void
  /** When set, an empty "online / not set" option is offered first. */
  emptyLabel?: string
  /**
   * Show the private kebele/landmark inputs. Turn off where only the
   * public sub-city + city label is stored (e.g. the public needs board).
   */
  exactFields?: boolean
  className?: string
}) {
  const { t } = useI18n()
  const id = useId()
  const isCustom = selection === CUSTOM_AREA_VALUE
  const set = (patch: Partial<CustomAddress>) =>
    onCustomChange({ ...custom, ...patch })

  return (
    <div className={className}>
      <div className='space-y-1.5'>
        <Label htmlFor={`${id}-area`}>{label}</Label>
        <select
          id={`${id}-area`}
          className='flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm sm:h-10'
          value={selection}
          onChange={(event) => onSelectionChange(event.target.value)}
        >
          {emptyLabel !== undefined && <option value=''>{emptyLabel}</option>}
          {areas.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
          <option value={CUSTOM_AREA_VALUE}>{t('address.other')}</option>
        </select>
      </div>
      {isCustom && (
        <div className='mt-3 space-y-3 rounded-xl border bg-muted/40 p-3'>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor={`${id}-city`}>{t('address.city')} *</Label>
              <Input
                id={`${id}-city`}
                value={custom.city}
                maxLength={CUSTOM_ADDRESS_LIMITS.city}
                onChange={(event) => set({ city: event.target.value })}
                placeholder={t('address.city_ph')}
                autoComplete='address-level2'
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor={`${id}-sub-city`}>
                {t('address.sub_city')} *
              </Label>
              <Input
                id={`${id}-sub-city`}
                value={custom.subCity}
                maxLength={CUSTOM_ADDRESS_LIMITS.subCity}
                onChange={(event) => set({ subCity: event.target.value })}
                placeholder={t('address.sub_city_ph')}
                autoComplete='address-level3'
              />
            </div>
            {exactFields && (
              <>
                <div className='space-y-1.5'>
                  <Label htmlFor={`${id}-kebele`}>{t('address.kebele')}</Label>
                  <Input
                    id={`${id}-kebele`}
                    value={custom.kebele}
                    maxLength={CUSTOM_ADDRESS_LIMITS.kebele}
                    onChange={(event) => set({ kebele: event.target.value })}
                    placeholder={t('address.kebele_ph')}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor={`${id}-landmark`}>
                    {t('address.landmark')}
                  </Label>
                  <Input
                    id={`${id}-landmark`}
                    value={custom.landmark}
                    maxLength={CUSTOM_ADDRESS_LIMITS.landmark}
                    onChange={(event) => set({ landmark: event.target.value })}
                    placeholder={t('address.landmark_ph')}
                  />
                </div>
              </>
            )}
          </div>
          <p className='text-xs text-muted-foreground'>
            {t('address.private_note')}
          </p>
        </div>
      )}
    </div>
  )
}
