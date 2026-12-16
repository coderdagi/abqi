import { BookOpen, Download, Eye, Info } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const materials = [
  {
    id: 'm1',
    subject: 'Mathematics',
    title: 'Algebra — worksheet 3',
    teacher: 'Teacher Dawit',
    date: '10 Dec 2026',
  },
  {
    id: 'm2',
    subject: 'English',
    title: 'Reading comprehension — unit 2',
    teacher: 'Teacher Sara',
    date: '8 Dec 2026',
  },
  {
    id: 'm3',
    subject: 'Guitar',
    title: 'Open chords — practice sheet',
    teacher: 'Teacher Nahom',
    date: '5 Dec 2026',
  },
  {
    id: 'm4',
    subject: 'Mathematics',
    title: 'Geometry — triangles module',
    teacher: 'Teacher Dawit',
    date: '1 Dec 2026',
  },
  {
    id: 'm5',
    subject: 'English',
    title: 'Vocabulary list — week 6',
    teacher: 'Teacher Sara',
    date: '28 Nov 2026',
  },
  {
    id: 'm6',
    subject: 'Mathematics',
    title: 'Fractions — worksheet 2',
    teacher: 'Teacher Dawit',
    date: '24 Nov 2026',
  },
]

function openPreview(title: string) {
  toast.success(`Opening "${title}" (preview)`)
}

function downloadMaterial(title: string) {
  toast.success(`Downloading "${title}" (preview)`)
}

export function MaterialsPage() {
  return (
    <>
      <header className='border-b bg-background/90 px-4 py-5 backdrop-blur sm:px-6 lg:px-10'>
        <div>
          <p className='text-sm font-semibold text-teal'>Materials</p>
          <h1 className='mt-1 text-2xl font-semibold tracking-tight'>
            Modules &amp; worksheets
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            From the teachers you have booked with.
          </p>
        </div>
      </header>

      <main className='space-y-6 p-4 sm:p-6 lg:p-10'>
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {materials.map((material) => (
            <article
              key={material.id}
              className='flex flex-col gap-3 rounded-2xl border bg-card p-4'
            >
              <div className='flex flex-wrap items-center gap-2'>
                <Badge variant='secondary'>{material.subject}</Badge>
                <BookOpen className='size-4 text-muted-foreground' />
              </div>
              <div className='min-w-0'>
                <h2 className='font-semibold'>{material.title}</h2>
                <p className='mt-1 text-sm text-muted-foreground'>
                  {material.teacher} · uploaded {material.date}
                </p>
              </div>
              <div className='mt-auto flex flex-wrap gap-2 border-t pt-3'>
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => openPreview(material.title)}
                >
                  <Eye className='me-1 size-4' /> View
                </Button>
                <Button
                  size='sm'
                  onClick={() => downloadMaterial(material.title)}
                >
                  <Download className='me-1 size-4' /> Download
                </Button>
              </div>
            </article>
          ))}
        </div>

        <Card className='border-teal/20 bg-teal/5'>
          <CardHeader>
            <CardTitle className='flex items-center gap-2'>
              <Info className='size-5 text-teal' /> The 15-day rule
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className='text-sm leading-6 text-muted-foreground'>
              Teachers must upload new material every 15 days — worksheets,
              modules or practice sheets — so your child always has something
              fresh to work on between lessons.
            </p>
          </CardContent>
        </Card>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>
    </>
  )
}
