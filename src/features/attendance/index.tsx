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
import { QrCard } from '@/components/qr-card'

export function AttendancePage(){
 const role=useAuthStore().auth.user?.role[0]
 const [date,setDate]=useState(new Date().toISOString().slice(0,10))
 return (<><Header/><Main className='space-y-4'>
  <h1 className='text-2xl font-semibold'>Attendance</h1>
  <Card><CardHeader><CardTitle>QR check-in</CardTitle></CardHeader>
  <CardContent className='space-y-3 text-sm text-muted-foreground'>
   <p>Manual attendance marking is not connected yet. Teachers can open a real QR check-in session for a lesson; student check-ins are saved in Abqi.</p>
   {role==='teacher'||role==='admin'||role==='owner' ? (<div className='flex flex-wrap items-end gap-3'>
     <label className='text-sm'>Date <input type='date' className='ml-2 rounded-xl border bg-background px-3 py-2' value={date} onChange={e=>setDate(e.target.value)} /></label>
     <CheckinQrPanel courseName='Abqi lesson' date={date} /></div>)
   : <p>When your teacher opens a check-in session, scan their QR code to check in.</p>}
  </CardContent></Card></Main></>)
}

function CheckinQrPanel({
  courseName,
  date,
}: {
  courseName: string
  date: string
}) {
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
      toast.error('Could not create a check-in session.')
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
        <QrCode className='size-4' /> Check-in QR
      </Button>

      <Dialog open={open} onOpenChange={(v) => !v && handleClose()}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle>Lesson check-in QR</DialogTitle>
            <DialogDescription>
              Show this code to your class. Students scan it to mark themselves
              present for {courseName} on {date}.
            </DialogDescription>
          </DialogHeader>

          {creating || !session ? (
            <div className='py-8 text-center text-sm text-muted-foreground'>
              Creating session…
            </div>
          ) : (
            <div className='space-y-4'>
              <QrCard
                title='Scan to check in'
                description='Open while taking attendance — closes when you leave this dialog.'
                url={checkinUrl}
                fileName={`checkin-${courseName}-${date}.png`}
              />
              <div className='flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm'>
                <span className='inline-flex items-center gap-1.5 font-medium'>
                  <Users className='size-4 text-brand' /> {checkedInCount}{' '}
                  checked in
                </span>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  onClick={handleClose}
                >
                  <X className='size-3.5' /> Close session
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

