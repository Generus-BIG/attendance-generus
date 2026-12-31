import { getRouteApi } from '@tanstack/react-router'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/page-header'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { ParticipantsDialogs } from './components/participants-dialogs'
import { ParticipantsPrimaryButtons } from './components/participants-primary-buttons'
import { ParticipantsProvider } from './components/participants-provider'
import { ParticipantsTable } from './components/participants-table'
import { ParticipantsCRUDProvider } from './context/participants-context'

const route = getRouteApi('/admin/participants/')

export function Participants() {
  const search = route.useSearch()
  const navigate = route.useNavigate()

  return (
    <ParticipantsCRUDProvider>
      <ParticipantsProvider>
        <Header fixed>
          <Search />
          <div className='ms-auto flex items-center space-x-4'>
            <ThemeSwitch />
            <ConfigDrawer />
            <ProfileDropdown />
          </div>
        </Header>

        <Main className='flex flex-1 flex-col gap-4 sm:gap-6'>
          <PageHeader
            kicker='Absensi MuMiBig'
            title='Daftar Sensus'
            description='Kelola data peserta Generus MuMiBig di sini.'
            actions={<ParticipantsPrimaryButtons />}
          />
          <ParticipantsTable search={search} navigate={navigate} />
        </Main>

        <ParticipantsDialogs />
      </ParticipantsProvider>
    </ParticipantsCRUDProvider>
  )
}
