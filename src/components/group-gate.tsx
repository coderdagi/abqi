import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'

interface GateState {
  show: boolean
  blocking: boolean
  groupUrl: string
  message: string
}

const HIDDEN: GateState = {
  show: false,
  blocking: false,
  groupUrl: 'https://t.me/abqiet',
  message: '',
}

/**
 * Telegram group gate: Abqi users must join @abqiet (admin can turn this
 * off in Admin → Telegram bot; owner/admin bypass). Membership is
 * verified server-side (getChatMember) and cached on the profile.
 * Verified non-members get a blocking prompt; unknown membership (bot
 * token not added yet, or manual account with no Telegram linked) gets
 * a dismissible join banner — nobody is locked out before verification
 * is possible.
 */
export function GroupGate() {
  const [state, setState] = useState<GateState>(HIDDEN)
  const [busy, setBusy] = useState(false)
  const [dismissed, setDismissed] = useState(
    () => sessionStorage.getItem('abqi-group-banner-dismissed') === '1'
  )

  const check = useCallback(async () => {
    const { data: sessionData } = await supabase.auth.getSession()
    const userId = sessionData.session?.user.id
    if (!userId) {
      setState(HIDDEN)
      return
    }
    const [{ data: settings }, { data: profile }] = await Promise.all([
      supabase
        .from('telegram_group_settings')
        .select('group_username,gate_enabled')
        .eq('id', 1)
        .maybeSingle(),
      supabase
        .from('profiles')
        .select('role,telegram_id,telegram_group_member')
        .eq('id', userId)
        .maybeSingle(),
    ])
    if (!settings?.gate_enabled || !profile) {
      setState(HIDDEN)
      return
    }
    if (['admin', 'owner'].includes(profile.role as string)) {
      setState(HIDDEN)
      return
    }
    const groupUrl = `https://t.me/${settings.group_username as string}`
    if (profile.telegram_group_member === true) {
      setState(HIDDEN)
      return
    }
    if (profile.telegram_group_member === false) {
      setState({
        show: true,
        blocking: true,
        groupUrl,
        message:
          'Join the Abqi Telegram group to use Abqi — booking and posting ads need it. / አብቂን ለመጠቀም የቴሌግራም ቡድኑን ይቀላቀሉ።',
      })
      return
    }
    // Unknown: try one server check if Telegram is linked.
    if (profile.telegram_id) {
      const { data } = await supabase.functions.invoke<{
        member: boolean | null
        message?: string
      }>('telegram-notify', { body: { action: 'check_group_membership' } })
      if (data?.member === true) {
        setState(HIDDEN)
        return
      }
      if (data?.member === false) {
        setState({
          show: true,
          blocking: true,
          groupUrl,
          message:
            data.message ??
            'Join the Abqi Telegram group to use Abqi, then tap Recheck.',
        })
        return
      }
    }
    setState({
      show: true,
      blocking: false,
      groupUrl,
      message:
        'Join our Telegram group @abqiet for new course ads and updates. / ለአዳዲስ ማስታወቂያዎች ቡድናችንን ይቀላቀሉ።',
    })
  }, [])

  useEffect(() => {
    void check()
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => void check())
    return () => subscription.unsubscribe()
  }, [check])

  async function recheck() {
    setBusy(true)
    const { data } = await supabase.functions.invoke<{
      member: boolean | null
      message?: string
    }>('telegram-notify', { body: { action: 'check_group_membership' } })
    setBusy(false)
    if (data?.member === true) {
      setState(HIDDEN)
    } else {
      setState((s) => ({
        ...s,
        message: data?.message ?? s.message,
        blocking: data?.member === false ? true : s.blocking,
      }))
    }
  }

  if (!state.show) return null
  if (!state.blocking && dismissed) return null

  const card = (
    <div className='mx-auto w-full max-w-md rounded-xl border bg-background p-5 shadow-lg'>
      <h2 className='text-lg font-semibold'>Join Abqi on Telegram</h2>
      <p className='mt-2 text-sm text-muted-foreground'>{state.message}</p>
      <div className='mt-4 flex flex-wrap gap-2'>
        <Button className='min-h-11' asChild>
          <a href={state.groupUrl} target='_blank' rel='noreferrer'>
            Join @abqiet
          </a>
        </Button>
        <Button
          variant='outline'
          className='min-h-11'
          disabled={busy}
          onClick={() => void recheck()}
        >
          {busy ? 'Checking…' : 'I joined — Recheck'}
        </Button>
        {!state.blocking && (
          <Button
            variant='ghost'
            className='min-h-11'
            onClick={() => {
              sessionStorage.setItem('abqi-group-banner-dismissed', '1')
              setDismissed(true)
            }}
          >
            Later
          </Button>
        )}
      </div>
    </div>
  )

  if (state.blocking) {
    return (
      <div className='fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4'>
        {card}
      </div>
    )
  }
  return (
    <div className='pointer-events-none fixed inset-x-0 bottom-20 z-[60] px-4 sm:bottom-4'>
      <div className='pointer-events-auto'>{card}</div>
    </div>
  )
}
