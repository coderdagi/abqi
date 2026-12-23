import { Plus } from 'lucide-react'
import { demoOnlyAction } from '@/lib/mutate'
import { Button } from '@/components/ui/button'
import { AdminHeader, PageMain, SectionCard, StatusBadge } from './components'

const categories = [
  {
    name: 'Academics',
    subjects: [
      { name: 'Mathematics', exams: '1 active exam · 40 questions' },
      { name: 'Physics', exams: '1 active exam · 35 questions' },
      { name: 'Chemistry', exams: 'Draft exam · 20 questions' },
      { name: 'Biology', exams: '1 active exam · 30 questions' },
      { name: 'English', exams: '1 active exam · 30 questions' },
    ],
  },
  {
    name: 'Skills & hobbies',
    subjects: [
      { name: 'Guitar', exams: '1 active exam · 15 questions' },
      { name: 'Music theory', exams: 'No exam yet' },
      { name: 'Homework help', exams: 'No exam needed' },
    ],
  },
]

export function AdminSubjects() {
  return (
    <>
      <AdminHeader
        title='Subjects & exams'
        subtitle='Categories, subjects, questions and answer keys.'
        action={
          <Button
            variant='outline'
            onClick={() =>
              demoOnlyAction('New subject form opens here')
            }
          >
            <Plus className='me-1 size-4' /> Add subject
          </Button>
        }
      />
      <PageMain>
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          Pass mark is 70% and a retry is allowed after 30 days. Answer keys
          live in a separate table — applicants can never read them.
        </div>

        <div className='grid gap-4 lg:grid-cols-2'>
          {categories.map((category) => (
            <SectionCard key={category.name} title={category.name}>
              <div className='space-y-3'>
                {category.subjects.map((subject) => (
                  <div
                    key={subject.name}
                    className='flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3'
                  >
                    <div>
                      <p className='font-medium'>{subject.name}</p>
                      <p className='text-sm text-muted-foreground'>
                        {subject.exams}
                      </p>
                    </div>
                    <StatusBadge
                      tone={
                        subject.exams.startsWith('1 active')
                          ? 'success'
                          : subject.exams.startsWith('Draft')
                            ? 'warning'
                            : 'muted'
                      }
                    >
                      {subject.exams.startsWith('1 active')
                        ? 'active'
                        : subject.exams.startsWith('Draft')
                          ? 'draft'
                          : 'none'}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </SectionCard>
          ))}
        </div>
      </PageMain>
    </>
  )
}
