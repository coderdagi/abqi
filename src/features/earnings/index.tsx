import { RealBookingsDashboard } from '@/features/dashboard/real-bookings-dashboard'
import { useAuthStore } from '@/stores/auth-store'
export function EarningsPage(){
 const name=useAuthStore().auth.user?.name||'there'
 return <><RealBookingsDashboard name={name} title='Earnings' /><p className='mx-auto max-w-3xl px-4 pb-8 text-sm text-muted-foreground'>Totals below count only your real bookings. Payouts are handled manually by Abqi; there is no payout system in the app yet.</p></>
}
