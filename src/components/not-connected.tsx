import { Link } from '@tanstack/react-router'
import { Construction } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

export function NotConnectedPage({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <>
      <Header />
      <Main>
        <Card className='mx-auto max-w-2xl'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <Construction className='size-5' /> {title}
            </CardTitle>
          </CardHeader>
          <CardContent className='space-y-4 text-sm text-muted-foreground'>
            <p>{description}</p>
            <p>
              This feature is not connected to real data yet, so Abqi shows
              nothing here instead of sample content.
            </p>
            <div className='flex flex-wrap gap-2'>
              <Button asChild>
                <Link to='/dashboard'>Go to dashboard</Link>
              </Button>
              <Button asChild variant='outline'>
                <Link to='/teachers'>Find a teacher</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </Main>
    </>
  )
}
