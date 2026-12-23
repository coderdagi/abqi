import { Clock3, Coins, MapPin, Upload } from 'lucide-react'
import { demoOnlyAction } from '@/lib/mutate'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { PageHero } from '@/components/dashboard/page-hero'

const stats = [
  { label: 'Paid this month', value: 'ETB 4,200', tone: 'success' },
  { label: 'Awaiting verification', value: 'ETB 800', tone: 'warning' },
  { label: 'Ride claims covered', value: 'ETB 350', tone: 'primary' },
] as const

const lessons = [
  { lesson: 'Mathematics · Hana', price: 500, rate: 75, status: 'Paid' },
  { lesson: 'English · Mimi', price: 600, rate: 80, status: 'Paid' },
  { lesson: 'Guitar · Miki', price: 450, rate: 75, status: 'Pending' },
  { lesson: 'Science · Sara', price: 550, rate: 80, status: 'Pending' },
  { lesson: 'Mathematics · Dawit', price: 400, rate: 75, status: 'Paid' },
]

const levels = [
  { name: 'Starter', share: 75, lessons: 0 },
  { name: 'Active', share: 80, lessons: 20 },
  { name: 'Trusted', share: 85, lessons: 75 },
  { name: 'Expert', share: 90, lessons: 200 },
  { name: 'Elite', share: 95, lessons: 500 },
]

const currentLevel = 'Starter'
const lessonsTaught = 18
const nextLevel = levels[1]
const progressWidth = `${Math.min(
  Math.round((lessonsTaught / nextLevel.lessons) * 100),
  100
)}%`

const rideClaims = [
  {
    id: 'ride-1',
    route: 'Bole → Kazanchis',
    distance: '6.4 km',
    claimed: 120,
    approved: 120,
    status: 'Approved',
  },
  {
    id: 'ride-2',
    route: 'Megenagna → Piassa',
    distance: '8.1 km',
    claimed: 150,
    approved: 100,
    status: 'Partly covered',
  },
]

function etb(amount: number) {
  const fraction = Number.isInteger(amount) ? 0 : 2
  return `ETB ${amount.toLocaleString('en-US', {
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  })}`
}

export function EarningsPage() {
  return (
    <>
      <PageHero art='teaching'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Teaching
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          Earnings
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Per lesson share, payouts and ride claims.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        <div className='grid gap-4 sm:grid-cols-3'>
          {stats.map((stat) => (
            <Card key={stat.label}>
              <CardContent className='flex items-center gap-4 p-5'>
                <span
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-2xl',
                    stat.tone === 'success' && 'bg-tint-mint text-success',
                    stat.tone === 'warning' && 'bg-tint-butter text-warning',
                    stat.tone === 'primary' && 'bg-primary/10 text-primary'
                  )}
                >
                  {stat.tone === 'success' && <Coins className='size-5' />}
                  {stat.tone === 'warning' && <Clock3 className='size-5' />}
                  {stat.tone === 'primary' && <MapPin className='size-5' />}
                </span>
                <div>
                  <p className='text-sm text-muted-foreground'>{stat.label}</p>
                  <p className='mt-1 text-2xl font-semibold'>{stat.value}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Per lesson</CardTitle>
            <p className='text-sm text-muted-foreground'>
              Your share is the lesson price at your current share level.
            </p>
          </CardHeader>
          <CardContent>
            <div className='overflow-x-auto'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lesson</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>Your share</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lessons.map((row) => (
                    <TableRow key={row.lesson}>
                      <TableCell className='font-medium'>
                        {row.lesson}
                      </TableCell>
                      <TableCell className='text-muted-foreground'>
                        {etb(row.price)}
                      </TableCell>
                      <TableCell className='font-semibold'>
                        {etb((row.price * row.rate) / 100)}{' '}
                        <span className='font-normal text-muted-foreground'>
                          at {row.rate}%
                        </span>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'text-sm font-medium',
                            row.status === 'Paid'
                              ? 'text-success'
                              : 'text-warning'
                          )}
                        >
                          {row.status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className='grid gap-6 sm:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Coins className='size-5 text-primary' /> Share level
              </CardTitle>
              <p className='text-sm text-muted-foreground'>
                {currentLevel} · {levels[0].share}% — you keep {levels[0].share}
                % of every lesson price.
              </p>
            </CardHeader>
            <CardContent className='space-y-4'>
              <div>
                <div className='flex items-center justify-between gap-3 text-sm'>
                  <span className='font-medium'>
                    {nextLevel.name} · {nextLevel.share}%
                  </span>
                  <span className='text-muted-foreground'>
                    {lessonsTaught} of {nextLevel.lessons} lessons
                  </span>
                </div>
                <div className='mt-2 h-2.5 w-full overflow-hidden rounded-full bg-muted'>
                  <div
                    className='h-full rounded-full bg-primary'
                    style={{ width: progressWidth }}
                  />
                </div>
              </div>
              <ul className='space-y-2 text-sm'>
                {levels.map((level) => (
                  <li
                    key={level.name}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-xl border p-3',
                      level.name === currentLevel && 'border-teal/20 bg-teal/5'
                    )}
                  >
                    <span
                      className={cn(
                        level.name === currentLevel &&
                          'font-semibold text-primary'
                      )}
                    >
                      {level.name} · {level.share}%
                    </span>
                    <span className='text-muted-foreground'>
                      {level.lessons} lessons
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <MapPin className='size-5 text-teal' /> Ride claims
              </CardTitle>
              <p className='text-sm text-muted-foreground'>
                Travel costs for in-person lessons, covered by Abqi.
              </p>
            </CardHeader>
            <CardContent className='space-y-3'>
              {rideClaims.map((claim) => (
                <div key={claim.id} className='rounded-xl border p-3'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <span className='text-sm font-medium'>{claim.route}</span>
                    <Badge
                      variant='outline'
                      className={cn(
                        'font-medium',
                        claim.status === 'Approved'
                          ? 'bg-tint-mint text-success'
                          : 'bg-tint-butter text-warning'
                      )}
                    >
                      {claim.status}
                    </Badge>
                  </div>
                  <div className='mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground'>
                    <span>{claim.distance}</span>
                    <span>Claimed {etb(claim.claimed)}</span>
                    <span className='text-success'>
                      Approved {etb(claim.approved)}
                    </span>
                  </div>
                </div>
              ))}
              <Button
                variant='outline'
                onClick={() => demoOnlyAction('Receipt uploaded')}
              >
                <Upload className='me-2 size-4' /> Upload receipt
              </Button>
            </CardContent>
          </Card>
        </div>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Demo sample data — not your real figures yet
        </p>
      </main>
    </>
  )
}
