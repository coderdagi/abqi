import { AdminHeader, PageMain, SectionCard } from './components'

export function AdminSubjects() {
  return (
    <>
      <AdminHeader
        title='Subjects & exams'
        subtitle='Categories, subjects, questions and answer keys.'
      />
      <PageMain>
        <div className='rounded-2xl border bg-card p-4 text-sm text-muted-foreground'>
          Pass mark is 70% and a retry is allowed after 30 days. Answer keys
          will live in a separate table — applicants can never read them.
        </div>

        <SectionCard title='No subjects connected yet'>
          <p className='text-sm text-muted-foreground'>
            There is no subjects or exams table in the database yet, so no
            subject list is shown here. Teachers currently type their own
            subjects on their directory row (see Teachers). Once subjects and
            exams tables exist, they will be managed on this page.
          </p>
        </SectionCard>
      </PageMain>
    </>
  )
}
