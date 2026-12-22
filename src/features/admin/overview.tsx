import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdminHeader, PageMain, StatCard } from './components'

const figures = [
  ['Bookings this month', '148'],
  ['Completed lessons', '312'],
  ['Abqi income', 'ETB 41,200'],
  ['Repeat bookings', '38%'],
]

export function AdminOverview() {
  return (
    <>
      <AdminHeader
        title='Overview'
        subtitle='Payments, applications, safety and platform figures.'
        action={
          <Button asChild className='rounded-full'>
            <Link to='/admin/payouts'>
              Create payout <ArrowRight className='ms-2 size-4' />
            </Link>
          </Button>
        }
      />
      <PageMain>
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
          <StatCard
            label='Payments waiting'
            value='12'
            hint='Oldest: 3 hours (target 12h)'
            hintClass='text-warning'
          />
          <StatCard
            label='Teacher applications'
            value='1'
            hint='1 passed exam · ready to review'
            hintClass='text-success'
          />
          <StatCard
            label='Open safety reports'
            value='3'
            hint='Review today'
            hintClass='text-warning'
          />
          <StatCard
            label='Disputes'
            value='2'
            hint='Both opened within 48h'
            hintClass='text-warning'
          />
          <StatCard
            label='Ride claims'
            value='4'
            hint='41% of monthly budget used'
          />
          <StatCard
            label='Late uploads'
            value='2'
            hint='Teachers hidden from new bookings after 7 days'
            hintClass='text-warning'
          />
        </div>

        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          {figures.map(([label, value]) => (
            <div key={label} className='rounded-2xl border bg-card p-4 sm:p-5'>
              <p className='text-sm text-muted-foreground'>{label}</p>
              <p className='mt-1 text-2xl font-semibold'>{value}</p>
            </div>
          ))}
        </div>

        <div className='rounded-2xl border bg-card p-4 sm:p-5'>
          <div className='flex flex-wrap items-center justify-between gap-2 text-sm'>
            <span className='font-medium'>Ride budget</span>
            <span className='text-muted-foreground'>
              ETB 4,100 of ETB 10,000 · warning at 80%
            </span>
          </div>
          <div className='mt-3 h-2 rounded-full bg-muted'>
            <div
              className='h-full rounded-full bg-highlight'
              style={{ width: '41%' }}
            />
          </div>
        </div>
      </PageMain>
    </>
  )
}
