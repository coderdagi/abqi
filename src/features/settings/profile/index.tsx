import { ContentSection } from '../components/content-section'
import { ProfileForm } from './profile-form'

export function SettingsProfile() {
  return (
    <ContentSection
      wide
      title='Profile'
      desc='Role-specific profile editor — each role has its own fields, preview and saving flow.'
    >
      <ProfileForm />
    </ContentSection>
  )
}
