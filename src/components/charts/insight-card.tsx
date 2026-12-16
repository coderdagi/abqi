import type { ReactNode } from 'react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

export const CHART_GRID = {
  strokeDasharray: '3 3',
  stroke: 'var(--border)',
  vertical: false,
} as const

export const CHART_AXIS = {
  stroke: 'transparent',
  tick: { fill: 'var(--muted-foreground)', fontSize: 11 },
} as const

export const CHART_TOOLTIP = {
  contentStyle: {
    background: 'var(--background)',
    border: '1px solid var(--border)',
    borderRadius: '0.625rem',
    fontSize: '12px',
    boxShadow: '0 4px 12px rgb(0 0 0 / 0.08)',
  },
  labelStyle: { color: 'var(--foreground)', fontWeight: 600 },
  itemStyle: { color: 'var(--muted-foreground)' },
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
    <Card>
      <CardHeader className='pb-2'>
        <CardTitle className='text-sm font-semibold'>{title}</CardTitle>
        <CardDescription className='text-xs'>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className='h-[220px] w-full'>{children}</div>
      </CardContent>
    </Card>
  )
}
