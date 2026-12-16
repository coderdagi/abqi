import { Pencil, Plus, ShieldCheck, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { children as seedChildren, type Child } from '@/lib/db'
import { useLive } from '@/lib/use-live'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

function editChild(name: string) {
  toast.success(`Editing ${name}'s account (preview)`)
}

function removeChild(name: string) {
  toast.success(`Removing ${name}'s account (preview)`)
}

function addChild() {
  toast.success('Add a child account (preview)')
}

export function ChildrenPage() {
  // Live family accounts from the API, seed children when offline.
  const children = useLive<Child[]>('/children', seedChildren)
  return (
    <>
      <header className='border-b bg-background/90 px-4 py-5 backdrop-blur sm:px-6 lg:px-10'>
        <div>
          <p className='text-sm font-semibold text-teal'>Family</p>
          <h1 className='mt-1 text-2xl font-semibold tracking-tight'>
            Children accounts
          </h1>
          <p className='mt-1 text-sm text-muted-foreground'>
            Add children, record consent, and manage their lessons.
          </p>
        </div>
      </header>

      <main className='space-y-6 p-4 sm:p-6 lg:p-10'>
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3'>
          {children.map((child) => (
            <Card key={child.id}>
              <CardHeader>
                <div className='flex items-start justify-between gap-3'>
                  <CardTitle className='flex items-center gap-2'>
                    <span className='grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary'>
                      <Users className='size-4' />
                    </span>
                    {child.name} · {child.grade}
                  </CardTitle>
                  <div className='flex shrink-0 gap-1'>
                    <Button
                      variant='ghost'
                      size='icon'
                      aria-label={`Edit ${child.name}`}
                      onClick={() => editChild(child.name)}
                    >
                      <Pencil className='size-4' />
                    </Button>
                    <Button
                      variant='ghost'
                      size='icon'
                      aria-label={`Remove ${child.name}`}
                      onClick={() => removeChild(child.name)}
                    >
                      <X className='size-4' />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className='space-y-3'>
                <p className='text-sm text-muted-foreground'>
                  Born {child.birthYear} · {child.subjects.join(', ')}
                </p>
                <Badge className='bg-[#dff4e8] text-success'>
                  {child.consent}
                </Badge>
              </CardContent>
            </Card>
          ))}

          <button
            type='button'
            onClick={addChild}
            className='flex min-h-32 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-5 text-muted-foreground transition-colors hover:border-teal/40 hover:text-foreground'
          >
            <span className='grid size-10 place-items-center rounded-full bg-teal/5 text-teal'>
              <Plus className='size-5' />
            </span>
            <span className='font-medium'>Add child</span>
            <span className='text-sm'>
              One account per child, managed by you
            </span>
          </button>
        </div>

        <Card className='border-teal/20 bg-teal/5'>
          <CardContent className='flex flex-col gap-4 p-5 sm:flex-row sm:items-start'>
            <ShieldCheck className='mt-0.5 size-5 shrink-0 text-teal' />
            <div>
              <p className='font-medium'>Safety during lessons</p>
              <p className='mt-1 text-sm leading-6 text-muted-foreground'>
                A parent receives every class link and an adult stays nearby
                during lessons. Nothing is recorded without your consent.
              </p>
            </div>
          </CardContent>
        </Card>

        <p className='pb-2 text-center text-xs text-muted-foreground'>
          Sample data · Phase 1 preview
        </p>
      </main>
    </>
  )
}
