import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Link, useBlocker, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Check, ListFilter, Pencil, Table2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfigDrawer } from '@/components/config-drawer'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { ProfileDropdown } from '@/components/profile-dropdown'
import { Search } from '@/components/search'
import { ThemeSwitch } from '@/components/theme-switch'
import { MonthPickerSelect } from '../../components/month-picker-select'
import { useEnsureMonthlyReport } from '../../hooks/use-lupg-queries'
import { isReportMonthAvailable, reportMonthKey } from '../../utils/month-utils'
import { AttendanceReview } from './attendance-review'
import { createReviewAutosave } from './autosave'
import { isQuickSection, REVIEW_SECTIONS, type ReviewSection } from './model'
import { Overview } from './overview'
import { ProgramReview } from './program-review'
import { type DetailSection } from './report-section'
import { type ReviewGroup, useReportReview } from './use-report-review'

const ReportDetail = lazy(() => import('./report-detail'))
const GroupSectionView = lazy(() => import('./group-section-view'))

type Panel = 'overview' | ReviewSection
const PANELS: { id: Panel; label: string }[] = [
  { id: 'overview', label: 'Ringkasan' },
  ...REVIEW_SECTIONS,
]

export default function MonthlyReportReview({
  selectedMonth,
}: {
  selectedMonth?: string
}) {
  const month =
    selectedMonth && isReportMonthAvailable(selectedMonth)
      ? selectedMonth
      : reportMonthKey()
  const navigate = useNavigate()
  const { groups, programs, loading, error, retry } = useReportReview(month)
  const create = useEnsureMonthlyReport()
  const [queue] = useState(createReviewAutosave)
  const saves = useSyncExternalStore(
    queue.subscribe,
    queue.getSnapshot,
    queue.getSnapshot
  )
  const [editing, setEditing] = useState(false)
  const [onlyFindings, setOnlyFindings] = useState(false)
  const [active, setActive] = useState<{
    panel: Panel
    month: string
    group?: string
  }>()
  const [selectedProgram, setSelectedProgram] = useState<string>()
  const [detail, setDetail] = useState<{
    groupId: string
    section: DetailSection
    month: string
  }>()
  const workspace = useRef<HTMLDivElement>(null)
  const tabScroller = useRef<HTMLDivElement>(null)
  const detailTrigger = useRef<HTMLElement>(null)
  const panel = active?.month === month ? active.panel : 'overview'
  const selectedGroup = active?.month === month ? active.group : undefined
  const detailGroup =
    detail?.month === month
      ? groups.find(({ id }) => id === detail.groupId)
      : undefined
  const failed = [...saves].filter(([, entry]) => entry.status === 'error')
  const pending = [...saves].filter(([, entry]) => entry.status !== 'saved')
  const hasPending = pending.length > 0

  useBlocker({
    enableBeforeUnload: hasPending,
    shouldBlockFn: ({ current, next }) =>
      hasPending &&
      current.pathname !== next.pathname &&
      !window.confirm(
        'Masih ada isian yang belum tersimpan. Tinggalkan halaman ini?'
      ),
  })

  useEffect(() => {
    const scroller = tabScroller.current
    if (scroller && scroller.scrollWidth > scroller.clientWidth) {
      scroller
        .querySelector('[data-state="active"]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    if (selectedGroup) {
      workspace.current
        ?.querySelector('[data-selected-group]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [panel, selectedGroup])

  function open(group: ReviewGroup, section: ReviewSection | 'status') {
    if (section !== 'status' && isQuickSection(section)) {
      setActive({ panel: section, month, group: group.id })
      if (section === 'program') {
        const missing = group.findings.program.missing[0]
        if (missing)
          setSelectedProgram(
            programs.find((program) => program.name === missing)?.code
          )
      }
      return
    }
    detailTrigger.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    setDetail({ groupId: group.id, section, month })
  }

  function createReport(groupId: string, targetMonth = month) {
    create.mutate(
      { kelompokId: groupId, month: targetMonth },
      {
        onError: (problem) =>
          toast.error(
            problem instanceof Error
              ? problem.message
              : 'Gagal membuat laporan.'
          ),
      }
    )
  }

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
      <Main className='flex min-w-0 flex-1 flex-col gap-4 sm:gap-6'>
        <div className='flex flex-wrap items-end justify-between gap-4'>
          <div className='space-y-1'>
            <Link
              to='/admin/lupg/dashboard'
              search={{ month }}
              className='inline-flex min-h-8 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground'
            >
              <ArrowLeft aria-hidden='true' className='size-4' /> Dashboard LUPG
            </Link>
            <h1 className='text-2xl font-bold tracking-tight'>
              Review Laporan Bulanan
            </h1>
          </div>
          <div className='flex w-full flex-wrap items-center gap-2 sm:w-auto'>
            <MonthPickerSelect
              value={month}
              onChange={(value) => {
                void navigate({
                  to: '/admin/lupg/reports',
                  search: { month: value },
                })
              }}
              className='w-full sm:w-56'
            />
            {panel === 'overview' && (
              <Button
                type='button'
                variant={onlyFindings ? 'secondary' : 'outline'}
                aria-pressed={onlyFindings}
                onClick={() => setOnlyFindings(!onlyFindings)}
              >
                <ListFilter aria-hidden='true' /> Perlu dicek
              </Button>
            )}
            <Button
              type='button'
              variant={editing ? 'secondary' : 'default'}
              onClick={() => setEditing(!editing)}
            >
              {editing ? (
                <Table2 aria-hidden='true' />
              ) : (
                <Pencil aria-hidden='true' />
              )}
              {editing ? 'Kembali ke Review' : 'Mode Edit'}
            </Button>
          </div>
        </div>

        {(editing || hasPending) && (
          <div className='flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/60 px-3 py-2 text-sm'>
            <p className='flex items-center gap-2'>
              <Check aria-hidden='true' className='size-4 shrink-0' />
              {hasPending
                ? `${pending.length} isian belum tersimpan`
                : 'Mode Edit aktif. Perubahan tersimpan otomatis.'}
            </p>
            {failed.length > 0 && (
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={() => failed.forEach(([key]) => void queue.retry(key))}
              >
                Coba lagi ({failed.length})
              </Button>
            )}
          </div>
        )}

        <Tabs
          value={panel}
          activationMode='manual'
          onValueChange={(value) =>
            setActive({ panel: value as Panel, month, group: selectedGroup })
          }
          className='min-w-0 gap-4'
        >
          <div
            ref={tabScroller}
            className='min-w-0 overflow-x-auto border-b pb-2 sm:overflow-visible'
          >
            <TabsList
              aria-label='Bagian review'
              className='h-auto min-w-max justify-start gap-1 rounded-none bg-transparent p-0.5 sm:w-full sm:min-w-0 sm:flex-wrap sm:gap-0.5'
            >
              {PANELS.map(({ id, label }) => (
                <TabsTrigger
                  key={id}
                  value={id}
                  className='h-10 min-h-11 flex-none px-2.5 data-[state=active]:bg-muted data-[state=active]:shadow-none sm:min-h-9 sm:px-1.5'
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value={panel} ref={workspace} className='min-w-0'>
            {error ? (
              <div className='space-y-3 rounded-lg border p-5'>
                <p role='alert' className='text-sm text-destructive'>
                  Data review gagal dimuat.
                </p>
                <Button type='button' variant='outline' onClick={retry}>
                  Coba lagi
                </Button>
              </div>
            ) : loading ? (
              <div role='status' className='space-y-2'>
                <span className='sr-only'>Memuat laporan kelompok…</span>
                <Skeleton className='h-16 w-full' />
                <Skeleton className='h-80 w-full' />
              </div>
            ) : groups.length === 0 ? (
              <p className='rounded-lg border p-5 text-sm text-muted-foreground'>
                Belum ada kelompok untuk ditinjau.
              </p>
            ) : (
              <>
                {panel === 'overview' ? (
                  <Overview
                    groups={groups}
                    onlyFindings={onlyFindings}
                    editing={editing}
                    createPending={create.isPending}
                    onOpen={open}
                    onCreate={createReport}
                  />
                ) : panel === 'program' ? (
                  <ProgramReview
                    groups={groups}
                    programs={programs}
                    month={month}
                    selectedProgram={selectedProgram}
                    onProgramChange={setSelectedProgram}
                    editing={editing}
                    queue={queue}
                    selectedGroup={selectedGroup}
                    onCreate={createReport}
                    createPending={create.isPending}
                  />
                ) : isQuickSection(panel) ? (
                  <AttendanceReview
                    groups={groups}
                    month={month}
                    section={panel}
                    editing={editing}
                    queue={queue}
                    selectedGroup={selectedGroup}
                  />
                ) : (
                  <Suspense
                    fallback={
                      <p
                        role='status'
                        className='text-sm text-muted-foreground'
                      >
                        Memuat bagian laporan…
                      </p>
                    }
                  >
                    <GroupSectionView
                      groups={groups}
                      selectedGroup={selectedGroup}
                      section={panel}
                      month={month}
                      editing={editing}
                      createPending={create.isPending}
                      onGroupChange={(group) =>
                        setActive({ panel, month, group })
                      }
                      onCreate={createReport}
                    />
                  </Suspense>
                )}
              </>
            )}
          </TabsContent>
        </Tabs>
      </Main>
      {detail && detailGroup && (
        <Suspense
          fallback={
            <span className='sr-only' role='status'>
              Memuat rincian…
            </span>
          }
        >
          <ReportDetail
            groups={groups}
            group={detailGroup}
            month={month}
            section={detail.section}
            editing={editing}
            pendingEdits={pending.some(([key]) =>
              key.startsWith(`${detailGroup.id}:${month}:`)
            )}
            createPending={create.isPending}
            onEdit={() => setEditing(true)}
            onGroupChange={(groupId) => setDetail({ ...detail, groupId })}
            onCreate={() => createReport(detailGroup.id)}
            onClose={() => {
              setDetail(undefined)
              requestAnimationFrame(() => detailTrigger.current?.focus())
            }}
          />
        </Suspense>
      )}
    </>
  )
}
