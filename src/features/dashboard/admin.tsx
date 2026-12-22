import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  CreditCard,
  Flag,
  ShieldCheck,
  Users,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  CHART_AXIS,
  CHART_GRID,
  CHART_TOOLTIP,
  InsightCard,
} from '@/components/charts/insight-card'
import { ListRow, NoteCard, StatusBadge } from '@/components/dashboard/cards'
import { PageHeader } from '@/components/dashboard/page-header'
import { StatTile } from '@/components/dashboard/stat-tile'

const trend = [
  { week: 'W1', bookings: 34, revenue: 18200 },
  { week: 'W2', bookings: 41, revenue: 21400 },
  { week: 'W3', bookings: 38, revenue: 19800 },
  { week: 'W4', bookings: 47, revenue: 25100 },
  { week: 'W5', bookings: 52, revenue: 27600 },
  { week: 'W6', bookings: 49, revenue: 26300 },
  { week: 'W7', bookings: 58, revenue: 31200 },
  { week: 'W8', bookings: 63, revenue: 34500 },
]

const roleDistribution = [
  { name: 'Learner', value: 268, color: 'var(--chart-1)' },
  { name: 'Teacher', value: 74, color: 'var(--chart-2)' },
  { name: 'Parent', value: 96, color: 'var(--chart-3)' },
  { name: 'Admin', value: 12, color: 'var(--chart-4)' },
  { name: 'Owner', value: 2, color: 'var(--chart-5)' },
]

const paymentQueue = [
  ['Selam T.', 'TXN-48213', 'ETB 600'],
  ['Yonas G.', 'TXN-48210', 'ETB 450'],
  ['Miki A.', 'TXN-48205', 'ETB 750'],
]

const approvals = [
  ['Abel Tesfaye', 'Mathematics · exam passed · ID verified'],
  ['Ruth Kebede', 'English · exam scheduled · 18 Dec'],
]

const reports = [
  ['Payout claim late', 'Ride · 3 hours ago', 'warning'],
  ['Missed lesson report', 'Learner · today', 'warning'],
  ['Ride overcharge query', 'Teacher · yesterday', 'muted'],
] as const

export function AdminDashboard({ name }: { name: string }) {
  return (
    <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
      <PageHeader
        art='operations'
        eyebrow='Admin dashboard'
        title={
          <>
            Operations at a glance, {name}{' '}
            <span className='animate-float-slow inline-block'>🛡️</span>
          </>
        }
        description='Receipts, teacher approvals and ride payouts are reviewed by the Abqi team — keep the queue moving.'
        actions={
          <>
            <Button asChild variant='outline'>
              <Link to='/admin/reports'>Open reports</Link>
            </Button>
            <Button asChild variant='brand'>
              <Link to='/admin'>
                Admin panel <ArrowRight className='size-4' />
              </Link>
            </Button>
          </>
        }
      />

      <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-4'>
        <StatTile
          tint='lilac'
          icon={CreditCard}
          label='Payments to verify'
          value='12'
          hint='Oldest waiting 3 hours'
        />
        <StatTile
          tint='mint'
          icon={Users}
          label='Teacher applications'
          value={
            <>
              1{' '}
              <span className='text-sm font-normal text-on-tint-muted'>
                passed exam
              </span>
            </>
          }
          hint='6 in the pipeline'
        />
        <StatTile
          tint='butter'
          icon={Coins}
          label='Ride claims'
          value='41%'
          hint='of the monthly budget used'
        />
        <StatTile
          tint='blush'
          icon={Flag}
          label='Open reports'
          value='3'
          hint='Review today'
        />
      </div>

      <div className='grid gap-6 xl:grid-cols-[1.4fr_1fr]'>
        <div className='min-w-0 space-y-6'>
          <div className='relative overflow-hidden rounded-[1.75rem] bg-primary p-6 text-primary-foreground shadow-float sm:p-7'>
            <div
              aria-hidden
              className='pointer-events-none absolute -end-16 -top-20 size-56 rounded-full bg-brand/35 blur-3xl'
            />
            <div className='relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between'>
              <div>
                <p className='text-xs font-semibold tracking-[0.14em] uppercase opacity-70'>
                  Today&apos;s queue
                </p>
                <h2 className='mt-3 font-display text-2xl font-semibold tracking-tight'>
                  12 receipts · 1 approval · 3 reports
                </h2>
                <p className='mt-1.5 text-sm opacity-75'>
                  Target: receipts checked within 12 hours, teacher reply within
                  24 hours.
                </p>
              </div>
              <Button asChild variant='secondary' size='lg'>
                <Link to='/admin/payments'>
                  Start reviewing <ArrowUpRight className='size-4' />
                </Link>
              </Button>
            </div>
          </div>

          <Card>
            <CardHeader className='flex flex-row items-center justify-between gap-3'>
              <div>
                <CardTitle>Payment queue</CardTitle>
                <p className='mt-1 text-sm text-muted-foreground'>
                  Receipts waiting for verification.
                </p>
              </div>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/admin/payments'>All payments</Link>
              </Button>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              {paymentQueue.map(([person, txn, amount]) => (
                <ListRow
                  key={txn}
                  icon={CreditCard}
                  title={person}
                  meta={txn}
                  trailing={
                    <div className='flex items-center gap-3'>
                      <span className='text-sm font-semibold'>{amount}</span>
                      <Button asChild size='sm'>
                        <Link to='/admin/payments'>Review</Link>
                      </Button>
                    </div>
                  }
                />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Teacher approvals</CardTitle>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              {approvals.map(([person, state]) => (
                <ListRow
                  key={person}
                  icon={Users}
                  title={person}
                  meta={state}
                  trailing={
                    <Button asChild variant='outline' size='sm'>
                      <Link to='/admin/teachers'>Open</Link>
                    </Button>
                  }
                />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <AlertTriangle className='size-4 text-warning' /> Recent reports
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-2.5'>
              {reports.map(([title, meta, tone]) => (
                <ListRow
                  key={title}
                  title={title}
                  meta={meta}
                  trailing={<StatusBadge tone={tone}>Open</StatusBadge>}
                />
              ))}
            </CardContent>
          </Card>
        </div>

        <div className='min-w-0 space-y-6'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <CheckCircle2 className='size-4 text-brand' /> Operations today
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-2.5 text-sm'>
              {[
                ['Receipts checked', '9'],
                ['Messages answered', '14'],
                ['Rides assigned', '6'],
                ['Teachers approved', '1'],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className='flex items-center justify-between rounded-2xl bg-muted/45 px-3.5 py-3'
                >
                  <span className='text-muted-foreground'>{label}</span>
                  <span className='font-semibold'>{value}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <ShieldCheck className='size-4 text-brand' /> System status
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-3 text-sm'>
              {['Payments', 'Meeting links', 'Notifications'].map((service) => (
                <div
                  key={service}
                  className='flex items-center justify-between'
                >
                  <span className='text-muted-foreground'>{service}</span>
                  <span className='flex items-center gap-2 text-success'>
                    <span className='size-2 rounded-full bg-success' />
                    Operational
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>

          <NoteCard tint='butter' title='Quick actions'>
            Jump straight into the busiest queues of the day.
            <div className='mt-3 flex flex-wrap gap-2'>
              <Button asChild variant='outline' size='sm'>
                <Link to='/admin'>Admin panel</Link>
              </Button>
              <Button asChild variant='ghost' size='sm'>
                <Link to='/help-center'>Help center</Link>
              </Button>
            </div>
          </NoteCard>

          <NoteCard tint='mint' icon={ShieldCheck} title='Operations note'>
            Payment confirmation, teacher approval and ride payouts are reviewed
            by the Abqi team. Report anything that looks wrong so it can be
            handled the same day.
          </NoteCard>
        </div>
      </div>

      <section aria-label='Insights' className='grid gap-4 lg:grid-cols-2'>
        <InsightCard
          title='Bookings & revenue'
          description='Weekly bookings and cleared revenue (ETB)'
        >
          <ResponsiveContainer width='100%' height='100%'>
            <AreaChart data={trend}>
              <defs>
                <linearGradient id='admin-rev' x1='0' y1='0' x2='0' y2='1'>
                  <stop
                    offset='0%'
                    stopColor='var(--chart-1)'
                    stopOpacity={0.3}
                  />
                  <stop
                    offset='100%'
                    stopColor='var(--chart-1)'
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid {...CHART_GRID} />
              <XAxis dataKey='week' {...CHART_AXIS} />
              <YAxis yAxisId='b' {...CHART_AXIS} width={30} />
              <YAxis
                yAxisId='r'
                orientation='right'
                {...CHART_AXIS}
                width={44}
              />
              <Tooltip {...CHART_TOOLTIP} />
              <Area
                yAxisId='r'
                type='monotone'
                dataKey='revenue'
                name='Revenue'
                stroke='var(--chart-1)'
                strokeWidth={2.5}
                fill='url(#admin-rev)'
              />
              <Area
                yAxisId='b'
                type='monotone'
                dataKey='bookings'
                name='Bookings'
                stroke='var(--chart-2)'
                strokeWidth={2.5}
                fill='var(--chart-2)'
                fillOpacity={0.08}
              />
            </AreaChart>
          </ResponsiveContainer>
        </InsightCard>
        <InsightCard
          title='Users by role'
          description='Platform population across all roles'
        >
          <ResponsiveContainer width='100%' height='100%'>
            <PieChart>
              <Pie
                data={roleDistribution}
                dataKey='value'
                nameKey='name'
                innerRadius={55}
                outerRadius={85}
                paddingAngle={3}
                stroke='none'
              >
                {roleDistribution.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip {...CHART_TOOLTIP} />
              <Legend
                iconType='circle'
                wrapperStyle={{
                  fontSize: 11,
                  color: 'var(--muted-foreground)',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </InsightCard>
      </section>

      <p className='pb-2 text-center text-xs text-muted-foreground'>
        Sample data · Phase 1 preview
      </p>
    </main>
  )
}
