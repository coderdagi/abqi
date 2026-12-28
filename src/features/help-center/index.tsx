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
import { useI18n } from '@/lib/i18n'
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
import { EmptyState } from '@/components/empty-state'
import { HelpContact } from '@/components/help-contact'
import { PageHero } from '@/components/dashboard/page-hero'
import { faqSections, topQuestionKeys, type FaqSection } from './data'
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
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const [openIds, setOpenIds] = useState<string[]>([])

  const searching = query.trim() !== ''
  const allSections = useMemo<FaqSection[]>(
    () => [
      {
        id: 'top-questions',
        title: t('phase3.top_questions'),
        entries: topQuestionKeys.map((item) => ({
          id: item.id,
          question: t(item.questionKey),
          answer: t(item.answerKey),
        })),
      },
      ...faqSections,
    ],
    [t]
  )
  const sections = useMemo(
    () => filterSections(allSections, query),
    [allSections, query]
  )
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
          {t('help.eyebrow')}
        </p>
        <h1 className='mt-3 font-display text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.35rem]'>
          {t('help.title')}
        </h1>
        <p className='mt-1 text-sm text-muted-foreground'>{t('help.sub')}</p>
      </PageHero>

      <main className='mx-auto w-full max-w-[92rem] space-y-6 p-4 sm:p-6 lg:p-8'>
        {/* Search */}
        <div className='space-y-3'>
          <div className='relative'>
            <Search className='absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('help.search_ph')}
              className='ps-9 pe-9'
              aria-label={t('help.search_ph')}
            />
            {query !== '' && (
              <button
                type='button'
                onClick={() => setQuery('')}
                aria-label={t('help.clear_search')}
                className='absolute end-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
              >
                <X className='size-4' />
              </button>
            )}
          </div>
          {searching && (
            <p className='text-sm text-muted-foreground'>
              {matches === 1
                ? t('help.matches_one', { count: matches, query: query.trim() })
                : t('help.matches_many', {
                    count: matches,
                    query: query.trim(),
                  })}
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
                {t('help.peer_students_title')}
              </span>
              <span className='mt-0.5 block text-xs leading-5 text-muted-foreground'>
                {t('help.peer_students_desc')}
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
                {t('help.peer_teachers_title')}
              </span>
              <span className='mt-0.5 block text-xs leading-5 text-muted-foreground'>
                {t('help.peer_teachers_desc')}
              </span>
            </span>
            <ArrowRight className='ms-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5' />
          </Link>
        </div>

        {/* FAQ */}
        {sections.length === 0 ? (
          <EmptyState
            icon={Search}
            title={t('help.none_title')}
            description={t('help.none_sub')}
            action={{
              label: t('help.clear_search'),
              onClick: () => setQuery(''),
            }}
            secondaryAction={{
              label: t('state.go_bookings'),
              to: '/bookings',
            }}
            className='bg-card'
          />
        ) : (
          <div className='space-y-6'>
            {sections.map((section) => (
              <section key={section.id} className='space-y-3'>
                <div className='flex items-baseline justify-between gap-2'>
                  <h2 className='text-base font-semibold'>{section.title}</h2>
                  <span className='text-xs text-muted-foreground'>
                    {section.entries.length === 1
                      ? t('help.answers_one', { count: section.entries.length })
                      : t('help.answers_many', {
                          count: section.entries.length,
                        })}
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
              <Mail className='size-4 shrink-0 text-teal' />{' '}
              {t('help.contact_title')}
            </CardTitle>
            <CardDescription>{t('help.contact_desc')}</CardDescription>
          </CardHeader>
          <CardContent className='space-y-3 text-sm'>
            <div className='flex items-center gap-2'>
              <Mail className='size-4 shrink-0 text-muted-foreground' />
              <a
                href='mailto:help@abqi.et'
                className='font-medium text-teal underline-offset-4 hover:underline'
              >
                help@abqi.et
              </a>
            </div>
            <div className='flex items-start gap-2'>
              <Phone className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
              <div>
                <p className='font-medium'>{t('help.phone_title')}</p>
                <p className='text-muted-foreground'>{t('help.phone_hours')}</p>
                <HelpContact showEmail className='justify-start' />
              </div>
            </div>
            <div className='flex items-start gap-2'>
              <Clock className='mt-0.5 size-4 shrink-0 text-muted-foreground' />
              <p className='text-muted-foreground'>{t('help.safety_note')}</p>
            </div>
            <div className='flex items-center gap-2 border-t pt-3'>
              <MapPin className='size-4 shrink-0 text-muted-foreground' />
              <p className='text-muted-foreground'>{t('help.location')}</p>
            </div>
          </CardContent>
        </Card>

        <HelpContact showEmail className='pb-2' />
      </main>
    </>
  )
}
