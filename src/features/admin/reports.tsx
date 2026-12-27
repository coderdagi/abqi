import { AdminHeader, PageMain, SectionCard } from './components'

export function AdminReports() {
  return (
    <>
      <AdminHeader
        title='Reports'
        subtitle='Safety first — assign, note and resolve every report.'
      />
      <PageMain>
        <div className='rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm'>
          <span className='font-medium'>Safety reports</span> are handled the
          same day. Children need parent consent and an adult nearby during
          lessons — there is no public chat and no ads.
        </div>

        <SectionCard title='No reports connected yet'>
          <p className='text-sm text-muted-foreground'>
            There is no reports table in the database yet, so there is nothing
            to review here and no sample reports are shown. Once a reports
            table and an in-app report form exist, real reports will appear on
            this page.
          </p>
        </SectionCard>
      </PageMain>
    </>
  )
}
