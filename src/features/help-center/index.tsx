import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  ChevronDown,
  Clock,
  GraduationCap,
  HeartHandshake,
  Mail,
  MapPin,
  Phone,
  Search,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { PageHero } from '@/components/dashboard/page-hero'
import { faqSections, type FaqSection } from './data'
import { FeedbackForm, ReportForm } from './forms'

function filterSections(sections: FaqSection[], query: string): FaqSection[] {
  const q = query.trim().toLowerCase()
  if (!q) return sections
  return sections
    .map((section) => ({
      ...section,
      entries: section.entries.filter(
        (entry) =>
          entry.question.toLowerCase().includes(q) ||
          entry.answer.toLowerCase().includes(q)
      ),
    }))
    .filter((section) => section.entries.length > 0)
}

export function HelpCenterPage() {
  const [query, setQuery] = useState('')
  const [openIds, setOpenIds] = useState<string[]>([])

  const searching = query.trim() !== ''
  const sections = useMemo(() => filterSections(faqSections, query), [query])
  const matches = sections.reduce(
    (total, section) => total + section.entries.length,
    0
  )

  function toggleEntry(id: string, open: boolean) {
    setOpenIds((ids) =>
      open ? [...ids, id] : ids.filter((item) => item !== id)
    )
  }

  return (
    <>
      <PageHero art='learning'>
        <p className='inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[0.68rem] font-semibold tracking-[0.14em] text-muted-foreground uppercase shadow-soft'>
          Help center
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          How can we help?
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>
          Search the answers below, or send the Abki team a message — safety
          reports are handled the same day.
        </p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {/* Search */}
        <div className='space-y-3'>
          <div className='relative'>
            <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder='Search help…'
              className='ps-9 pe-9'
              aria-label='Search help'
            />
            {query !== '' && (
              <button
                type='button'
                onClick={() => setQuery('')}
                aria-label='Clear search'
                className='absolute end-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
              >
                <X className='size-4' />
              </button>
            )}
          </div>
          {searching && (
            <p className='text-sm text-muted-foreground'>
              {matches} {matches === 1 ? 'answer' : 'answers'} matching “
              {query.trim()}”
            </p>
          )}
        </div>

        {/* Peer support circles */}
        <div className='grid gap-3 sm:grid-cols-2'>
          <Link
            to='/support'
            search={{ room: 'students' }}
            className='group flex items-start gap-3 rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft transition-colors hover:border-brand/40'
          >
            <span className='grid size-10 shrink-0 place-items-center rounded-full bg-tint-lilac text-brand'>
              <GraduationCap className='size-5' />
            </span>
            <span className='min-w-0'>
              <span className='block font-semibold'>
                Students helping students
              </span>
              <span className='mt-0.5 block text-xs leading-5 text-muted-foreground'>
                Ask another learner about a tricky topic, find a study buddy or
                read the tip that made it click.
              </span>
            </span>
            <ArrowRight className='ms-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5' />
          </Link>
          <Link
            to='/support'
            search={{ room: 'teachers' }}
            className='group flex items-start gap-3 rounded-[1.5rem] border border-border/70 bg-card p-4 shadow-soft transition-colors hover:border-brand/40'
          >
            <span className='grid size-10 shrink-0 place-items-center rounded-full bg-tint-mint text-success'>
              <HeartHandshake className='size-5' />
            </span>
            <span className='min-w-0'>
              <span className='block font-semibold'>
                Teachers supporting teachers
              </span>
              <span className='mt-0.5 block text-xs leading-5 text-muted-foreground'>
                Cover a lesson, find a mentor, share a worksheet or ask how
                colleagues handle a hard class.
              </span>
            </span>
            <ArrowRight className='ms-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5' />
          </Link>
        </div>

        {/* FAQ */}
        {sections.length === 0 ? (
          <div className='rounded-2xl border bg-card p-10 text-center'>
            <Search className='mx-auto size-8 text-muted-foreground' />
            <p className='mt-3 font-medium'>No answers match your search</p>
            <p className='mt-1 text-sm text-muted-foreground'>
              Try a different word, or send the team a message below.
            </p>
            <Button
              variant='outline'
              className='mt-4'
              onClick={() => setQuery('')}
            >
              Clear search
            </Button>
          </div>
        ) : (
          <div className='space-y-6'>
            {sections.map((section) => (
              <section key={section.id} className='space-y-3'>
                <div className='flex items-baseline justify-between gap-2'>
                  <h2 className='text-base font-semibold'>{section.title}</h2>
                  <span className='text-xs text-muted-foreground'>
                    {section.entries.length}{' '}
                    {section.entries.length === 1 ? 'answer' : 'answers'}
                  </span>
                </div>
                <div className='space-y-2'>
                  {section.entries.map((entry) => (
                    <Collapsible
                      key={entry.id}
                      open={searching || openIds.includes(entry.id)}
                      onOpenChange={(open) => toggleEntry(entry.id, open)}
                      className='rounded-xl border bg-card'
                    >
                      <CollapsibleTrigger className='group flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3.5 text-start text-sm font-medium transition-colors hover:bg-accent/40'>
                        <span>{entry.question}</span>
                        <ChevronDown className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180' />
                      </CollapsibleTrigger>
                      <CollapsibleContent className='px-4 pb-4'>
                        <p className='text-sm leading-6 text-muted-foreground'>
                          {entry.answer}
                        </p>
                      </CollapsibleContent>
                    </Collapsible>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        {/* Report + feedback */}
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
          <ReportForm />
          <FeedbackForm />
        </div>

        {/* Contact */}
        <Card className='gap-4'>
          <CardHeader className='gap-1.5'>
            <CardTitle className='flex items-center gap-2 text-base'>
              <Mail className='size-4 shrink-0 text-teal' /> Contact the Abki
              team
            </CardTitle>
            <CardDescription>
              Replies come within one working day, Sunday to Thursday.
            </CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <div className='flex items-center gap-2'>
              <Mail className='size-4 shrink-0 text-muted-foreground' />
              <a
                href='mailto:help@abki.et'
                className='font-medium text-teal underline-offset-4 hover:underline'
              >
                help@abki.et
              </a>
            </div>
            <div className='flex items-start gap-2'>
              <Phone className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
              <div>
                <p className='font-medium'>Phone support · Sun–Thu</p>
                <p className='text-muted-foreground'>
                  9:00 AM – 6:00 PM (Addis Ababa time)
                </p>
              </div>
            </div>
            <div className='flex items-start gap-2'>
              <Clock className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
              <p className='text-muted-foreground'>
                Safety reports are handled the same day, even outside these
                hours.
              </p>
            </div>
            <div className='flex items-center gap-2 border-t pt-3'>
              <MapPin className='size-4 shrink-0 text-muted-foreground' />
              <p className='text-muted-foreground'>
                Addis Ababa · English (Amharic coming)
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
