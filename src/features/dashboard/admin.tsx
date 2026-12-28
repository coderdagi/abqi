import { Link } from '@tanstack/react-router'
import { useI18n } from '@/lib/i18n'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { HelpContact } from '@/components/help-contact'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'

export function AdminDashboard({ name }: { name: string }) {
  const { t } = useI18n()
  return (
    <>
      <Header />
      <Main className='space-y-4'>
        <h1 className='text-2xl font-semibold'>
          {t('dash.welcome_name', { title: t('dash.welcome'), name })}
        </h1>
        <Card>
          <CardHeader>
            <CardTitle>{t('dash.admin_title')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3 text-sm text-muted-foreground'>
            <p>{t('dash.admin_sub')}</p>
            <div className='flex flex-wrap gap-2'>
              <Button asChild className='min-h-11'>
                <Link to='/admin'>{t('dash.open_admin')}</Link>
              </Button>
              <Button asChild variant='outline' className='min-h-11'>
                <Link to='/users'>{t('dash.manage_users')}</Link>
              </Button>
            </div>
            <HelpContact className='justify-start' />
          </CardContent>
        </Card>
      </Main>
    </>
  )
}
