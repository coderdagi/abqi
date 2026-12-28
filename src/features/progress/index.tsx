import { RealBookingsDashboard } from '@/features/dashboard/real-bookings-dashboard'
import { useAuthStore } from '@/stores/auth-store'
export function ProgressPage(){
 const name=useAuthStore().auth.user?.name||'there'
 return <><RealBookingsDashboard name={name} title='Progress' /><p className='mx-auto max-w-3xl px-4 pb-8 text-sm text-muted-foreground'>Progress below is counted from your real bookings only. Homework and attendance percentages are not tracked yet.</p></>
}
