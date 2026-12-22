import { useEffect, useState } from 'react'
import { Download, Plus, Share, Smartphone, Sparkles, X } from 'lucide-react'
import { useI18n } from '@/lib/i18n'
import { INSTALL_EVENT, useInstall } from '@/lib/pwa'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

/**
 * Asks the visitor to put Abqi on their device.
 *
 * One component, three paths: the native install sheet where the browser
 * offers one (Android, desktop Chrome/Edge), written Share-sheet steps on iOS
 * and iPadOS, and an explanation for in-app browsers that cannot install at
 * all. Dismissing snoozes it for ten days — nobody gets asked on every visit.
 */
export function InstallPrompt() {
  const { t } = useI18n()
  const {
    installed,
    canPrompt,
    platform,
    inAppBrowser,
    iosNeedsSafari,
    snoozed,
    install,
    snooze,
  } = useInstall()
  const [visible, setVisible] = useState(false)
  const [stepsOpen, setStepsOpen] = useState(false)

  // Ask once the visitor has actually looked around, not on first paint.
  useEffect(() => {
    const open = () => setStepsOpen(true)
    window.addEventListener(INSTALL_EVENT, open as EventListener)
    return () =>
      window.removeEventListener(INSTALL_EVENT, open as EventListener)
  }, [])

  useEffect(() => {
    if (installed || snoozed) return
    const reveal = () => setVisible(true)
    const onScroll = () => {
      if (window.scrollY > window.innerHeight * 0.35) reveal()
    }
    const timer = window.setTimeout(reveal, 9000)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
    }
  }, [installed, snoozed])

  const isApple = platform === 'ios' || platform === 'ipados'

  const onInstall = async () => {
    if (canPrompt) {
      const outcome = await install()
      if (outcome !== 'unavailable') {
        setVisible(false)
        return
      }
    }
    setStepsOpen(true)
  }

  if (installed) return null

  return (
    <>
      {visible && !stepsOpen ? (
        <div className='pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:justify-end sm:px-5 sm:pb-5'>
          <div
            role='region'
            aria-label={t('install.title')}
            className='install-prompt pointer-events-auto w-full max-w-sm rounded-[1.4rem] border border-border/70 bg-card/95 p-3 shadow-float backdrop-blur-xl'
          >
            <div className='flex items-start gap-3'>
              <img
                src='/images/brand/icon-192.png'
                alt=''
                aria-hidden
                className='size-11 shrink-0 rounded-[0.9rem] border border-border/60 object-cover shadow-soft'
              />
              <div className='min-w-0 flex-1'>
                <p className='font-display text-[0.92rem] leading-tight font-semibold'>
                  {t('install.title')}
                </p>
                <p className='mt-1 text-[0.72rem] leading-5 text-muted-foreground'>
                  {t('install.subtitle')}
                </p>
              </div>
              <button
                type='button'
                onClick={() => {
                  setVisible(false)
                  snooze()
                }}
                aria-label={t('install.later')}
                className='-me-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground'
              >
                <X className='size-4' />
              </button>
            </div>
            <div className='mt-3 flex items-center gap-2'>
              <Button
                size='sm'
                variant='brand'
                className='h-9 flex-1 text-[0.8rem]'
                onClick={onInstall}
              >
                <Download className='size-4' />{' '}
                {canPrompt ? t('install.cta') : t('install.how')}
              </Button>
              <Button
                size='sm'
                variant='ghost'
                className='h-9 text-[0.78rem] text-muted-foreground'
                onClick={() => {
                  setVisible(false)
                  snooze()
                }}
              >
                {t('install.later')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <Sheet open={stepsOpen} onOpenChange={setStepsOpen}>
        <SheetContent side='bottom' className='sm:max-w-md sm:rounded-[1.6rem]'>
          <SheetHeader className='text-start'>
            <SheetTitle className='flex items-center gap-2.5 font-display text-xl tracking-tight'>
              <img
                src='/images/brand/icon-192.png'
                alt=''
                aria-hidden
                className='size-9 rounded-[0.8rem] border border-border/60 object-cover'
              />
              {t('install.sheet_title')}
            </SheetTitle>
            <SheetDescription>{t('install.sheet_sub')}</SheetDescription>
          </SheetHeader>

          <ol className='mt-4 grid gap-2.5 px-1'>
            {inAppBrowser ? (
              <Step
                icon={<Smartphone className='size-4' />}
                text={t('install.inapp')}
              />
            ) : isApple ? (
              <>
                {iosNeedsSafari ? (
                  <Step
                    icon={<Smartphone className='size-4' />}
                    text={t('install.ios_earlier_safari')}
                  />
                ) : null}
                <Step
                  icon={<Share className='size-4' />}
                  text={t('install.ios_share')}
                />
                <Step
                  icon={<Plus className='size-4' />}
                  text={t('install.ios_add')}
                />
                <Step
                  icon={<Sparkles className='size-4' />}
                  text={t('install.ios_confirm')}
                />
              </>
            ) : platform === 'android' ? (
              <>
                {canPrompt ? (
                  <Step
                    icon={<Download className='size-4' />}
                    text={t('install.android_install')}
                  />
                ) : null}
                <Step
                  icon={<Smartphone className='size-4' />}
                  text={t('install.android_menu')}
                />
                <Step
                  icon={<Sparkles className='size-4' />}
                  text={t('install.android_confirm')}
                />
              </>
            ) : (
              <>
                <Step
                  icon={<Download className='size-4' />}
                  text={t('install.desktop_address')}
                />
                <Step
                  icon={<Sparkles className='size-4' />}
                  text={t('install.desktop_menu')}
                />
              </>
            )}
          </ol>

          <p className='mt-4 rounded-[1rem] bg-tint-lilac/70 px-3.5 py-2.5 text-[0.72rem] leading-5 text-on-tint'>
            {t('install.note')}
          </p>

          {canPrompt ? (
            <Button
              variant='brand'
              className='mt-3 h-11 w-full'
              onClick={async () => {
                const outcome = await install()
                if (outcome !== 'unavailable') setStepsOpen(false)
              }}
            >
              <Download className='size-4' /> {t('install.cta')}
            </Button>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  )
}

function Step({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <li className='flex items-start gap-3 rounded-[1rem] border border-border/60 bg-card px-3.5 py-3'>
      <span className='mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-tint-mint text-success'>
        {icon}
      </span>
      <span className='text-[0.82rem] leading-6 text-foreground/90'>
        {text}
      </span>
    </li>
  )
}
