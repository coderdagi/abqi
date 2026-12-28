import { useEffect, useRef, useState } from 'react'
import { QrCode, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { closeCheckinSession, createCheckinSession, listSessionCheckins, type CheckinSession } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { useI18n } from '@/lib/i18n'
import { HelpContact } from '@/components/help-contact'
import { QrCard } from '@/components/qr-card'

export function AttendancePage(){
 const { t } = useI18n()
 const role=useAuthStore().auth.user?.role[0]
 const [date,setDate]=useState(new Date().toISOString().slice(0,10))
 return (<><Header/><Main className='space-y-4'>
  <h1 className='text-2xl font-semibold'>{t('attendance.title')}</h1>
  <Card><CardHeader><CardTitle>{t('attendance.qr_title')}</CardTitle></CardHeader>
  <CardContent className='space-y-3 text-sm text-muted-foreground'>
   <p>{t('attendance.sub')}</p>
   {role==='teacher'||role==='admin'||role==='owner' ? (<div className='flex flex-wrap items-end gap-3'>
     <label className='text-sm'>{t('attendance.date')} <input type='date' className='ml-2 rounded-xl border bg-background px-3 py-2' value={date} onChange={e=>setDate(e.target.value)} /></label>
     <CheckinQrPanel courseName={t('attendance.lesson_name')} date={date} /></div>)
   : <p>{t('attendance.student_note')}</p>}
   <HelpContact className='justify-start' />
  </CardContent></Card></Main></>)
}

function CheckinQrPanel({
  courseName,
  date,
}: {
  courseName: string
  date: string
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [session, setSession] = useState<CheckinSession | null>(null)
  const [creating, setCreating] = useState(false)
  const [checkedInCount, setCheckedInCount] = useState(0)
  // Tracks whether the dialog is still open across the async create call —
  // state alone isn't enough since a stale closure would still see `open`
  // as true even after the teacher dismissed the dialog mid-creation.
  const openRef = useRef(false)

  useEffect(() => {
    if (!open || !session) return
    let cancelled = false
    const refresh = () =>
      listSessionCheckins(session.id).then((rows) => {
        if (!cancelled) setCheckedInCount(rows.length)
      })
    refresh()
    const interval = setInterval(refresh, 4000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [open, session])

  async function handleOpen() {
    setOpen(true)
    openRef.current = true
    if (session) return
    setCreating(true)
    const created = await createCheckinSession(courseName, date)
    setCreating(false)
    if (!created) {
      toast.error(t('attendance.create_error'))
      setOpen(false)
      return
    }
    if (!openRef.current) {
      // The teacher dismissed the dialog before this finished — there's no
      // UI left to close it later, so close the session immediately instead
      // of leaving an orphaned open check-in session nobody can reach.
      void closeCheckinSession(created.id)
      return
    }
    setSession(created)
  }

  async function handleClose() {
    openRef.current = false
    if (session) await closeCheckinSession(session.id)
    setOpen(false)
    setSession(null)
    setCheckedInCount(0)
  }

  const checkinUrl = session
    ? `${window.location.origin}/checkin/${session.id}`
    : ''

  return (
    <>
      <Button type='button' variant='outline' onClick={handleOpen}>
        <QrCode className='size-4' /> {t('attendance.checkin_qr')}
      </Button>

      <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>{t('attendance.dialog_title')}</DialogTitle>
            <DialogDescription>
              {t('attendance.dialog_desc', {
                course: courseName,
                date,
              })}
            </DialogDescription>
          </DialogHeader>

          {creating || !session ? (
            <div className='py-8 text-center text-sm text-muted-foreground'>
              {t('attendance.creating')}
            </div>
          ) : (
            <div className='space-y-4'>
              <QrCard
                title={t('attendance.scan_title')}
                description={t('attendance.scan_desc')}
                url={checkinUrl}
                fileName={`checkin-${courseName}-${date}.png`}
              />
              <div className='flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm'>
                <span className='inline-flex items-center gap-1.5 font-medium'>
                  <Users className='size-4 text-brand' />{' '}
                  {t('attendance.checked_in_count', {
                    count: checkedInCount,
                  })}
                </span>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={handleClose}
                >
                  <X className='size-3.5' /> {t('attendance.close_session')}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

