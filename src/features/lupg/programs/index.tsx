import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { type Role } from '@/lib/rbac'
import { supabase } from '@/lib/supabase'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { KelompokSelector } from '../components/kelompok-selector'
import { MonthPicker } from '../components/month-picker'
import {
  useActivePrograms,
  useYearlyMatrixData,
  useYearlyProgramData,
} from '../hooks/use-lupg-queries'
import { AttendanceCharts } from '../monthly-reports/sections/attendance-charts'
import { currentMonthKey } from '../utils/month-utils'
import { DesaOverviewTab } from './components/desa-overview-tab'
import { ProgramAnalyticsCard } from './components/program-analytics-card'
import { ShodaqohAnalyticsSection } from './components/shodaqoh-analytics-section'
import { YearPicker } from './components/year-picker'
import './program-analytics.css'

interface Props {
  initialYear: number
  initialKelompokId?: string
  initialTab?: 'desa' | 'kelompok'
}

export function YearlyProgramTracker({
  initialYear,
  initialKelompokId,
  initialTab,
}: Props) {
  const [year, setYear] = useState(initialYear)
  const [kelompokId, setKelompokId] = useState<string | undefined>(
    initialKelompokId
  )

  const role = useAuthStore((s) => s.auth.role)
  const kelompokName = useAuthStore((s) => s.auth.kelompok)
  const typedRole = role as Role
  const isTeamManager = typedRole === 'team_manager'

  // Admin default = 'desa'; TM forced to 'kelompok' (Desa Overview hidden).
  const defaultTab: 'desa' | 'kelompok' = initialTab ?? 'desa'
  const [tab, setTabState] = useState<'desa' | 'kelompok'>(defaultTab)
  const [monthKey, setMonthKey] = useState<string>(() => currentMonthKey())

  // Sync tab to URL so admins can bookmark either view.
  const navigate = useNavigate()
  const setTab = (next: 'desa' | 'kelompok') => {
    setTabState(next)
    navigate({
      to: '/admin/lupg/programs',
      search: {
        tab: next,
        year: String(year),
        ...(kelompokId ? { kelompok: kelompokId } : {}),
      },
    })
  }

  // If user changes year, snap monthKey to Dec of that year (derived — no effect needed).
  const effectiveMonthKey = monthKey.startsWith(`${year}-`)
    ? monthKey
    : `${year}-12`
  const effectiveTab: 'desa' | 'kelompok' = isTeamManager ? 'kelompok' : tab

  const { data: kelompokOptions = [] } = useQuery({
    queryKey: ['lookup_values', 'GROUP'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lookup_values')
        .select('id, value')
        .eq('type', 'GROUP')
        .order('value')
      if (error) throw error
      return data as { id: string; value: string }[]
    },
  })

  const tmKelompokId = useMemo(
    () => kelompokOptions.find((o) => o.value === kelompokName)?.id,
    [kelompokOptions, kelompokName]
  )

  const resolvedKelompokId: string | undefined = isTeamManager
    ? tmKelompokId
    : kelompokId

  const { data, isLoading } = useYearlyProgramData(resolvedKelompokId, year)
  const { data: matrixData } = useYearlyMatrixData(resolvedKelompokId, year)
  const { data: programs = [] } = useActivePrograms()
  const current = currentMonthKey()

  return (
    <>
      <Header fixed>
        <Search />
        <div className='ms-auto flex items-center space-x-4'>
          <ThemeSwitch />
          <ConfigDrawer />
          <ProfileDropdown />
        </div>
      </Header>
      <Main className='program-analytics flex min-w-0 flex-1 flex-col gap-5 sm:gap-6'>
        <div className='flex flex-wrap items-start justify-between gap-x-5 gap-y-4'>
          <div className='min-w-0 flex-[1_1_26rem]'>
            <h2 className='text-2xl leading-tight font-semibold tracking-tight sm:text-[1.75rem]'>
              Program Analytics {year}
            </h2>
            <p className='mt-1.5 text-sm leading-relaxed text-muted-foreground'>
              Monitoring progres program per kelompok. Input dilakukan di{' '}
              <Link
                to='/admin/lupg/reports'
                className='underline underline-offset-2 hover:text-foreground'
              >
                halaman Laporan Bulanan
              </Link>
              .
            </p>
          </div>
          <div className='analytics-period flex max-w-full flex-wrap items-center gap-2'>
            {effectiveTab === 'desa' ? (
              <MonthPicker
                monthKey={effectiveMonthKey}
                onChange={setMonthKey}
              />
            ) : !isTeamManager ? (
              <KelompokSelector value={kelompokId} onChange={setKelompokId} />
            ) : null}
            <YearPicker year={year} onChange={setYear} />
          </div>
        </div>
        {!isTeamManager && (
          <Tabs
            value={effectiveTab}
            onValueChange={(v) => setTab(v as 'desa' | 'kelompok')}
          >
            <TabsList className='analytics-navigation'>
              <TabsTrigger value='desa'>Desa Overview</TabsTrigger>
              <TabsTrigger value='kelompok'>Per Kelompok</TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {effectiveTab === 'desa' ? (
          <DesaOverviewTab year={year} monthKey={effectiveMonthKey} />
        ) : !resolvedKelompokId ? (
          <div className='rounded-lg border border-dashed p-10 text-center text-muted-foreground'>
            {isTeamManager
              ? 'Memuat kelompok...'
              : 'Pilih kelompok untuk mulai.'}
          </div>
        ) : isLoading ? (
          <div className='flex items-center justify-center py-16 text-muted-foreground'>
            <Loader2 className='mr-2 h-5 w-5 animate-spin' />
            Memuat data program...
          </div>
        ) : programs.length === 0 ? (
          <div className='rounded-lg border border-dashed p-10 text-center text-muted-foreground'>
            Belum ada program aktif.
          </div>
        ) : (
          <div className='analytics-kelompok flex min-w-0 flex-col gap-5'>
            <AttendanceCharts
              year={year}
              currentMonthKey={current}
              monthlyReports={matrixData?.monthlyReports ?? []}
              metricReports={matrixData?.metricReports ?? []}
            />
            <div className='grid gap-4 xl:grid-cols-2'>
              {programs.map((p) => (
                <ProgramAnalyticsCard
                  key={p.code}
                  program={p}
                  year={year}
                  currentMonthKey={current}
                  monthlyReports={data?.monthlyReports ?? []}
                  programReports={data?.programReports ?? []}
                />
              ))}
            </div>
            <ShodaqohAnalyticsSection
              kelompokId={resolvedKelompokId}
              year={year}
              currentMonthKey={current}
            />
          </div>
        )}
      </Main>
    </>
  )
}
