import type { ReactNode } from 'react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export const CHART_GRID = {
  strokeDasharray: '4 6',
  stroke: 'var(--border)',
  vertical: false,
} as const

export const CHART_AXIS = {
  stroke: 'transparent',
  tick: { fill: 'var(--muted-foreground)', fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const

export const CHART_TOOLTIP = {
  contentStyle: {
    background: 'var(--popover)',
    border: '1px solid var(--border)',
    borderRadius: '1rem',
    fontSize: '12px',
    padding: '0.6rem 0.8rem',
    boxShadow: 'var(--shadow-float)',
  },
  labelStyle: { color: 'var(--foreground)', fontWeight: 600 },
  itemStyle: { color: 'var(--muted-foreground)' },
  cursor: { fill: 'var(--muted)', opacity: 0.5 },
} as const

export function InsightCard({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <Card className='overflow-hidden'>
      <CardHeader className='pb-1'>
        <CardTitle>{title}</CardTitle>
        <CardDescription className='text-xs'>{description}</CardDescription>
      </CardHeader>
      <CardContent className='pt-3'>
        <div className='h-[220px] w-full'>{children}</div>
      </CardContent>
    </Card>
  )
}
