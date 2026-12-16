import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowRight,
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
  { name: 'Learner', value: 268, color: 'var(--primary)' },
  { name: 'Teacher', value: 74, color: 'var(--teal)' },
  { name: 'Parent', value: 96, color: 'var(--highlight)' },
  { name: 'Admin', value: 12, color: 'var(--success)' },
  { name: 'Owner', value: 2, color: 'var(--warning)' },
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
  ['Payout claim late', 'Ride · 3 hours ago', 'text-warning'],
  ['Missed lesson report', 'Learner · today', 'text-warning'],
  ['Ride overcharge query', 'Teacher · yesterday', 'text-muted-foreground'],
]

export function AdminDashboard({ name }: { name: string }) {
  return (
    <>
      <header className='border-b bg-background/90 px-6 py-5 backdrop-blur lg:px-10'>
        <div className='flex items-center justify-between gap-4'>
          <div>
            <p className='text-sm font-semibold text-teal'>Admin dashboard</p>
            <h1 className='mt-1 text-2xl font-semibold tracking-tight'>
              Welcome back, {name}
            </h1>
          </div>
          <Button
            asChild
            className='rounded-full bg-primary hover:bg-primary/90'
          >
            <Link to='/admin'>
              Open admin panel <ArrowRight className='ms-2 size-4' />
            </Link>
          </Button>
        </div>
      </header>
      <main className='space-y-6 p-4 sm:p-6 lg:p-10'>
        <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#e9edff] text-primary'>
                <CreditCard className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>
                  Payments to verify
                </p>
                <p className='mt-1 text-2xl font-semibold'>
                  12{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    oldest 3h
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#dff4e8] text-success'>
                <Users className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>
                  Teacher applications
                </p>
                <p className='mt-1 text-2xl font-semibold'>
                  1{' '}
                  <span className='text-sm font-normal text-success'>
                    passed exam
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#fff1cf] text-warning'>
                <Coins className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>Ride claims</p>
                <p className='mt-1 text-2xl font-semibold'>
                  41%{' '}
                  <span className='text-sm font-normal text-muted-foreground'>
                    budget used
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className='flex items-center gap-4 p-5'>
              <span className='grid size-11 place-items-center rounded-2xl bg-[#fff1cf] text-warning'>
                <Flag className='size-5' />
              </span>
              <div>
                <p className='text-sm text-muted-foreground'>Open reports</p>
                <p className='mt-1 text-2xl font-semibold'>
                  3{' '}
                  <span className='text-sm font-normal text-warning'>
                    review today
                  </span>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
        <div className='grid gap-6 lg:grid-cols-[1.1fr_0.9fr]'>
          <div className='space-y-6'>
            <Card>
              <CardHeader>
                <CardTitle>Payment queue</CardTitle>
                <p className='text-sm text-muted-foreground'>
                  Receipts waiting for verification.
                </p>
              </CardHeader>
              <CardContent className='space-y-3'>
                {paymentQueue.map(([person, txn, amount]) => (
                  <div
                    key={txn}
                    className='flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between'
                  >
                    <div>
                      <p className='font-medium'>{person}</p>
                      <p className='text-sm text-muted-foreground'>{txn}</p>
                    </div>
                    <div className='flex items-center gap-3'>
                      <span className='font-semibold'>{amount}</span>
                      <Button asChild size='sm' className='rounded-full'>
                        <Link to='/admin'>Review</Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Teacher approvals</CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                {approvals.map(([person, state]) => (
                  <div
                    key={person}
                    className='flex items-center justify-between gap-3 rounded-xl border p-3 text-sm'
                  >
                    <div>
                      <p className='font-medium'>{person}</p>
                      <p className='text-muted-foreground'>{state}</p>
                    </div>
                    <Button
                      asChild
                      variant='outline'
                      size='sm'
                      className='rounded-full'
                    >
                      <Link to='/admin'>Open</Link>
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <AlertTriangle className='size-5 text-warning' /> Recent
                  reports
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                {reports.map(([title, meta, stateClass]) => (
                  <div
                    key={title}
                    className='flex items-center justify-between gap-3 rounded-xl border p-3 text-sm'
                  >
                    <div>
                      <p className='font-medium'>{title}</p>
                      <p className='text-muted-foreground'>{meta}</p>
                    </div>
                    <span className={`text-xs font-medium ${stateClass}`}>
                      Open
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
          <div className='space-y-6'>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <CheckCircle2 className='size-5 text-teal' /> Operations today
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3'>
                <div className='flex items-center justify-between text-sm'>
                  <span className='text-muted-foreground'>
                    Receipts checked
                  </span>
                  <span className='font-semibold'>9</span>
                </div>
                <div className='flex items-center justify-between text-sm'>
                  <span className='text-muted-foreground'>
                    Messages answered
                  </span>
                  <span className='font-semibold'>14</span>
                </div>
                <div className='flex items-center justify-between text-sm'>
                  <span className='text-muted-foreground'>Rides assigned</span>
                  <span className='font-semibold'>6</span>
                </div>
                <div className='flex items-center justify-between text-sm'>
                  <span className='text-muted-foreground'>
                    Teachers approved
                  </span>
                  <span className='font-semibold'>1</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className='flex items-center gap-2'>
                  <ShieldCheck className='size-5 text-teal' /> System status
                </CardTitle>
              </CardHeader>
              <CardContent className='space-y-3 text-sm'>
                <div className='flex items-center justify-between'>
                  <span className='text-muted-foreground'>Payments</span>
                  <span className='flex items-center gap-2 text-success'>
                    <span className='size-2 rounded-full bg-success' />
                    Operational
                  </span>
                </div>
                <div className='flex items-center justify-between'>
                  <span className='text-muted-foreground'>Meeting links</span>
                  <span className='flex items-center gap-2 text-success'>
                    <span className='size-2 rounded-full bg-success' />
                    Operational
                  </span>
                </div>
                <div className='flex items-center justify-between'>
                  <span className='text-muted-foreground'>Notifications</span>
                  <span className='flex items-center gap-2 text-success'>
                    <span className='size-2 rounded-full bg-success' />
                    Operational
                  </span>
                </div>
              </CardContent>
            </Card>
            <Card className='bg-[#faf9f5]'>
              <CardHeader>
                <CardTitle>Quick actions</CardTitle>
              </CardHeader>
              <CardContent className='flex flex-wrap gap-2'>
                <Button asChild variant='outline' className='rounded-full'>
                  <Link to='/admin'>Admin panel</Link>
                </Button>
                <Button asChild variant='ghost' className='rounded-full'>
                  <Link to='/help-center'>Help center</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
        <Card className='border-teal/20 bg-teal/5'>
          <CardContent className='flex flex-col gap-4 p-5 sm:flex-row sm:items-start'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <div>
              <p className='font-medium'>Operations note</p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                Payment confirmation, teacher approval, and ride payouts are
                reviewed by the Abki team. Report anything that looks wrong so
                it can be handled the same day.
              </p>
            </div>
          </CardContent>
        </Card>
        <section aria-label='Insights' className='grid gap-4 lg:grid-cols-2'>
          <InsightCard
            title='Bookings & revenue'
            description='Weekly bookings and cleared revenue (ETB)'
          >
            <ResponsiveContainer width='100%' height='100%'>
              <AreaChart data={trend}>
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
                  yAxisId='b'
                  type='monotone'
                  dataKey='bookings'
                  name='Bookings'
                  stroke='var(--teal)'
                  strokeWidth={2}
                  fill='var(--teal)'
                  fillOpacity={0.12}
                />
                <Area
                  yAxisId='r'
                  type='monotone'
                  dataKey='revenue'
                  name='Revenue'
                  stroke='var(--primary)'
                  strokeWidth={2}
                  fill='var(--primary)'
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
    </>
  )
}
