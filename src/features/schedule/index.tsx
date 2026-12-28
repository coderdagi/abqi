import { RealBookingsDashboard } from '@/features/dashboard/real-bookings-dashboard'
import { useAuthStore } from '@/stores/auth-store'
export function SchedulePage(){
 const name=useAuthStore().auth.user?.name||'there'
 return <><RealBookingsDashboard name={name} title='Schedule' /><p className='mx-auto max-w-3xl px-4 pb-8 text-sm text-muted-foreground'>Your real booked lessons are below. Set your weekly free times in Settings; blocked dates are not built yet.</p></>
}
