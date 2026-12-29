import {
  curriculumSubjects,
  extraSkills,
  subjectLabelsAmharic,
} from '@/lib/reference-data'
import { Badge } from '@/components/ui/badge'
import { AdminHeader, PageMain, SectionCard } from './components'

export function AdminSubjects() {
  return (
    <>
      <AdminHeader
        title='Subjects & exams'
        subtitle='Ethiopian curriculum subjects and extra skills used across Abqi.'
      />
      <PageMain>
        <SectionCard title={`Ethiopian curriculum (${curriculumSubjects.length})`}>
          <div className='flex flex-wrap gap-1.5'>
            {curriculumSubjects.map((subject) => (
              <Badge key={subject} variant='secondary'>
                {subject}
                {subjectLabelsAmharic[subject]
                  ? ` · ${subjectLabelsAmharic[subject]}`
                  : ''}
              </Badge>
            ))}
          </div>
          <p className='mt-3 text-sm text-muted-foreground'>
            These subjects appear in teacher profiles, the teacher search
            filter, and the booking request form.
          </p>
        </SectionCard>

        <SectionCard title={`Extra skills (${extraSkills.length})`}>
          <div className='flex flex-wrap gap-1.5'>
            {extraSkills.map((subject) => (
              <Badge key={subject} variant='outline'>
                {subject}
              </Badge>
            ))}
          </div>
        </SectionCard>

        <SectionCard title='Exams not connected yet'>
          <p className='text-sm text-muted-foreground'>
            There is no exams table in the database yet. The subject list
            above is the shared reference list in code; once subjects and
            exams tables exist, they will be managed on this page.
          </p>
        </SectionCard>
      </PageMain>
    </>
  )
}
