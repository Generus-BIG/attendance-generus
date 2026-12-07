import { ContentSection } from '../components/content-section'
import { ProfileForm } from './profile-form'

export function SettingsProfile() {
  return (
    <ContentSection
      title='Profile'
      desc='Manage your username, bio, and links.'
    >
      <ProfileForm />
    </ContentSection>
  )
}
