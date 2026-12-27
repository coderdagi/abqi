import { AdminHeader, PageMain, SectionCard } from './components'

export function AdminPayouts() {
  return (
    <>
      <AdminHeader
        title='Payouts'
        subtitle='Unpaid completed lessons and approved rides — weekly payouts.'
      />
      <PageMain>
        <SectionCard
          title='Unpaid completed lessons'
          description='A lesson is paid once — payout_items will reference the booking.'
        >
          <p className='text-sm text-muted-foreground'>
            Payouts are not connected yet: there is no payouts table in the
            database, so no unpaid amounts are calculated or shown here.
            Completed lessons themselves are real and visible under Bookings.
          </p>
        </SectionCard>

        <SectionCard title='Payout history'>
          <p className='text-sm text-muted-foreground'>
            No payout history yet. Once a payouts table exists, every payout
            created and paid will be listed here.
          </p>
        </SectionCard>
      </PageMain>
    </>
  )
}
