import { useEffect, useState, useReducer, useRef } from 'react'
import { z } from 'zod'
import { format } from 'date-fns'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { id as idLocale } from 'date-fns/locale'
import { Check, Search, Loader2, ChevronsUpDown, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { categoryLabel } from '@/lib/generus-categories'
import {
  type Venue,
  type FormBanner,
  KELOMPOK,
  KATEGORI,
  GENDER,
  ATTENDANCE_STATUS,
  PERMISSION_REASONS,
} from '@/lib/schema'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  formSearchScope,
  normalizeSearchText,
  getFormConfiguredKelompok,
  getFormKelompokOptions,
} from '../form-options'
import {
  attendancePosition,
  getLocationIssue,
  type LocationIssue,
} from '../location'
import { submitAttendanceForm, searchParticipants } from '../services'
import { getRegisterParticipantUrl } from '../utils/public-form-url'
import { LedgeCat } from './ledge-cat'
import { LocationNotice } from './location-notice'
import { LocationWarning } from './location-warning'
import './public-attendance.css'
import { AttendanceBanner, Twilight } from './twilight'

const publicFormSchema = z
  .object({
    participantId: z.string().optional().nullable(),
    tempName: z.string().min(2, 'Nama minimal 2 karakter'),
    tempGender: z.enum(GENDER),
    tempKelompok: z.enum(KELOMPOK),
    tempKategori: z.enum(KATEGORI),
    status: z.enum(ATTENDANCE_STATUS),
    permissionReason: z.string().optional().nullable(),
    notes: z.string().optional().nullable(),
  })
  .refine(
    (data) =>
      !(
        data.permissionReason === 'Lainnya' &&
        (!data.notes || data.notes.trim().length < 2)
      ),
    { message: 'Detail izin wajib diisi minimal 2 karakter', path: ['notes'] }
  )

type PublicFormValues = z.infer<typeof publicFormSchema>

interface PublicAttendanceFormProps {
  preview?: boolean
  formConfig: {
    venue?: Venue | null
    banner?: FormBanner | null
    id: string
    title: string
    slug: string
    description?: string | null
    allowedCategories?: string[]
    formType?: 'desa' | 'kelompok'
    kelompokId?: string | null
    kelompokName?: string | null
  }
}

export function PublicAttendanceForm({
  formConfig,
  preview = false,
}: PublicAttendanceFormProps) {
  const [state, setState] = useReducer(
    (
      current: {
        isSubmitted: boolean
        isSubmitting: boolean
        submittedName: string
        submittedGender: 'L' | 'P' | undefined
        open: boolean
        searchQuery: string
        debouncedQuery: string
      },
      change: Partial<typeof current>
    ) => ({ ...current, ...change }),
    {
      isSubmitted: false,
      isSubmitting: false,
      submittedName: '',
      submittedGender: undefined,
      open: false,
      searchQuery: '',
      debouncedQuery: '',
    }
  )
  const {
    isSubmitted,
    isSubmitting,
    submittedName,
    submittedGender,
    open,
    searchQuery,
    debouncedQuery,
  } = state

  const form = useForm<PublicFormValues>({
    resolver: zodResolver(publicFormSchema),
    defaultValues: {
      tempName: '',
      notes: '',
    },
  })

  const selectedId = form.watch('participantId')
  const submitRef = useRef<HTMLButtonElement>(null)
  const [warning, setWarning] = useState<LocationIssue>()
  const attendanceStatus = form.watch('status')
  const permissionReason = form.watch('permissionReason')
  const configuredKelompok = getFormConfiguredKelompok(formConfig)
  const kelompokOptions = getFormKelompokOptions(
    formConfig.formType,
    formConfig.kelompokName
  )
  const registerUrl = getRegisterParticipantUrl(formConfig.slug)

  useEffect(() => {
    if (!configuredKelompok) return
    form.setValue('tempKelompok', configuredKelompok)
  }, [configuredKelompok, form])

  const normalizedQuery = normalizeSearchText(searchQuery)
  useEffect(() => {
    const timer = setTimeout(() => {
      setState({ debouncedQuery: normalizedQuery })
    }, 300)
    return () => clearTimeout(timer)
  }, [normalizedQuery])

  const {
    data: matches,
    isError: isParticipantSearchError,
    isFetching,
    isPaused,
  } = useQuery({
    queryKey: [
      'form-participants',
      formConfig.id,
      formConfig.allowedCategories,
      formConfig.kelompokId,
      debouncedQuery,
    ],
    queryFn: () => searchParticipants(formConfig.id, debouncedQuery),
    enabled: open && normalizedQuery === debouncedQuery,
    staleTime: 0,
    retry: 1,
  })
  // Don't let Enter select an earlier match while the new text is debouncing.
  const isLoadingParticipants = normalizedQuery !== debouncedQuery || isFetching
  const searchFailed = isParticipantSearchError || isPaused
  const participants =
    isLoadingParticipants || searchFailed ? [] : (matches ?? [])

  async function onSubmit(data: PublicFormValues) {
    setState({ isSubmitting: true })
    try {
      const position = await attendancePosition(data.status, formConfig.venue)
      await submitAttendanceForm(formConfig.id, {
        position,
        participantId: data.participantId ?? undefined,
        status: data.status,
        permissionReason: data.permissionReason ?? undefined,
        notes: data.notes ?? undefined,
        tempName: data.tempName,
        tempKelompok: configuredKelompok ?? data.tempKelompok,
        tempKategori: data.tempKategori,
        tempGender: data.tempGender,
      })
      setState({
        submittedName: data.tempName,
        submittedGender: data.tempGender,
        isSubmitted: true,
      })
    } catch (_error) {
      const issue = getLocationIssue(_error)
      if (issue) {
        setWarning(issue)
        return
      }
      toast.error('Gagal mengirim absensi. Silakan coba lagi.')
    } finally {
      setState({ isSubmitting: false })
    }
  }

  const handleSelectParticipant = (participant: {
    id: string
    name: string
    gender: string
    group: string
    category: string
  }) => {
    form.setValue('participantId', participant.id)
    form.setValue('tempName', participant.name)

    // Auto-fill and map values if possible
    if (participant.gender === 'L' || participant.gender === 'P') {
      form.setValue('tempGender', participant.gender as 'L' | 'P')
    }

    // Validate against enums or set directly if matching
    if (KELOMPOK.includes(participant.group as (typeof KELOMPOK)[number])) {
      form.setValue(
        'tempKelompok',
        configuredKelompok ?? (participant.group as (typeof KELOMPOK)[number])
      )
    }

    // Map Categories: "GPN A" -> "A", "GPN B" -> "B", "AR" -> "AR"
    let category = participant.category
    if (category === 'GPN A') category = 'A'
    if (category === 'GPN B') category = 'B'
    if (category === 'Anak Remaja') category = 'AR'

    if (KATEGORI.includes(category as (typeof KATEGORI)[number])) {
      form.setValue('tempKategori', category as (typeof KATEGORI)[number])
    }

    setState({ open: false })
  }

  const receipt = useRef<HTMLElement>(null)
  useEffect(() => {
    if (isSubmitted) {
      receipt.current?.querySelector('h1')?.focus({ preventScroll: true })
      receipt.current?.scrollIntoView({ block: 'start' })
    }
  }, [isSubmitted])

  if (isSubmitted) {
    const honorific =
      submittedGender === 'P'
        ? 'Mba'
        : submittedGender === 'L'
          ? 'Mas'
          : 'Mas atau Mba'

    return (
      <article ref={receipt} className='roll-sheet roll-receipt'>
        <Twilight success banner={formConfig.banner}>
          <div className='roll-recorded'>
            <span className='roll-seal' aria-hidden>
              <Check size={22} strokeWidth={2.5} />
            </span>
            Absensi tersimpan
          </div>
          <p className='roll-receipt-date'>
            {format(new Date(), 'dd MMMM yyyy', { locale: idLocale })}
          </p>
        </Twilight>
        <div className='roll-thanks'>
          <h1 tabIndex={-1}>
            Alhamdulillah,{' '}
            <span>
              {honorific} {submittedName || 'peserta'}.
            </span>
          </h1>
          <p>
            Absensi untuk <strong>{formConfig.title}</strong> sudah tercatat.
          </p>
          <div className='roll-flourish' aria-hidden='true'>
            <svg
              width='22'
              height='22'
              viewBox='0 0 22 22'
              fill='none'
              stroke='currentColor'
              strokeWidth='1.5'
            >
              <path d='M11 1 14 5 18 4 17 8 21 11 17 14 18 18 14 17 11 21 8 17 4 18 5 14 1 11 5 8 4 4 8 5Z' />
              <circle cx='11' cy='11' r='2' />
            </svg>
          </div>
          <p className='roll-wish'>
            Alhamdulillahi Jazakumullahu Khoiro. Jika ada teman yang belum
            absen, mohon amsol diingatkan.
          </p>
          <p className='roll-close'>Kamu bisa menutup halaman ini.</p>
          <Button
            type='button'
            variant='outline'
            className='roll-repeat'
            onClick={() => {
              setState({
                isSubmitted: false,
                submittedName: '',
                submittedGender: undefined,
              })
              form.reset({
                participantId: undefined,
                tempName: '',
                tempGender: undefined,
                tempKelompok: configuredKelompok ?? undefined,
                tempKategori: undefined,
                status: undefined,
                permissionReason: undefined,
                notes: '',
              })
              setState({ searchQuery: '', debouncedQuery: '' })
            }}
          >
            <RotateCcw /> Kirim absensi lain
          </Button>
        </div>
      </article>
    )
  }

  return (
    <article className='roll-sheet'>
      <AttendanceBanner
        place={formConfig.venue?.name}
        banner={formConfig.banner}
        title={formConfig.title}
      />
      <div
        className='roll-fields bg-background px-6 pt-6 pb-8 text-foreground sm:px-8'
        inert={preview}
      >
        {formConfig.description && (
          <p className='mb-6 text-[15px] leading-relaxed whitespace-pre-wrap text-foreground/80'>
            {formConfig.description}
          </p>
        )}
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-10'>
            <div className='space-y-6'>
              <FormField
                control={form.control}
                name='tempName'
                render={({ field }) => (
                  <FormItem className='flex flex-col space-y-2'>
                    <FormLabel className='text-[15px] font-semibold text-foreground'>
                      Nama Lengkap
                    </FormLabel>
                    <Popover
                      open={open}
                      onOpenChange={(open) => setState({ open })}
                    >
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant='outline'
                            type='button'
                            role='combobox'
                            aria-expanded={open}
                            className={cn(
                              'group h-12 w-full max-w-[23rem] justify-start gap-2.5 rounded-xl border-border px-4 font-normal shadow-sm transition-colors hover:bg-muted',
                              !field.value && 'text-muted-foreground'
                            )}
                          >
                            <Search
                              aria-hidden
                              className='size-4 text-muted-foreground'
                            />
                            <span className='min-w-0 flex-1 truncate text-left text-[15px]'>
                              {field.value || 'Cari nama peserta...'}
                            </span>
                            <ChevronsUpDown className='ml-2 h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180' />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent
                        className='w-(--radix-popover-trigger-width) max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border-border p-0 shadow-lg motion-reduce:animate-none [&_[data-slot=command-input-wrapper]]:h-12'
                        align='start'
                      >
                        <Command shouldFilter={false} className='bg-popover'>
                          <CommandInput
                            aria-label='Cari nama'
                            placeholder='Cari nama...'
                            value={searchQuery}
                            onValueChange={(searchQuery) =>
                              setState({ searchQuery })
                            }
                            autoCapitalize='words'
                            autoCorrect='off'
                            spellCheck={false}
                            className='h-12 rounded-none text-base focus:ring-0 sm:text-sm'
                          />
                          <CommandList className='max-h-[min(17rem,40dvh)] overflow-y-auto'>
                            {isLoadingParticipants && (
                              <CommandGroup>
                                <div className='flex items-center justify-center p-6 text-sm font-medium text-muted-foreground'>
                                  <Loader2 className='mr-2 h-4 w-4 animate-spin' />
                                  Mencari...
                                </div>
                              </CommandGroup>
                            )}
                            {!isLoadingParticipants && searchFailed && (
                              <CommandEmpty className='py-4 text-center text-[15px]'>
                                <span className='font-medium text-destructive'>
                                  Pencarian peserta sedang tidak tersedia.
                                  Silakan coba lagi.
                                </span>
                              </CommandEmpty>
                            )}
                            {!isLoadingParticipants &&
                              !searchFailed &&
                              participants.length === 0 && (
                                <CommandEmpty className='py-4 text-center text-[15px]'>
                                  <div
                                    role='status'
                                    className='space-y-2 px-4 text-left text-sm leading-5'
                                  >
                                    <p className='font-semibold'>
                                      Nama tidak ditemukan di formulir ini.
                                    </p>
                                    <p>{formSearchScope(formConfig)}</p>
                                    <p>
                                      Sudah terdaftar di sensus? Cek ejaan atau
                                      hubungi panitia sebelum mendaftar lagi.
                                    </p>
                                    <Button
                                      variant='secondary'
                                      asChild
                                      className='h-11 w-full rounded-lg px-2 text-sm font-medium sm:w-auto'
                                    >
                                      <a href={registerUrl}>
                                        Daftar sebagai peserta baru
                                      </a>
                                    </Button>
                                  </div>
                                </CommandEmpty>
                              )}
                            <CommandGroup className='p-1.5'>
                              {participants.map((participant) => (
                                <CommandItem
                                  key={participant.id}
                                  value={participant.id}
                                  onSelect={() =>
                                    handleSelectParticipant(participant)
                                  }
                                  className={cn(
                                    'my-0.5 flex min-h-12 cursor-pointer items-center rounded-lg px-3 py-2 transition-colors',
                                    participant.id === selectedId
                                      ? 'bg-accent'
                                      : 'aria-selected:bg-accent/60'
                                  )}
                                >
                                  <div className='flex w-full min-w-0 flex-col gap-0.5'>
                                    <span className='text-[15px] font-medium wrap-anywhere'>
                                      {participant.name}
                                    </span>
                                    <span className='text-[13px] text-muted-foreground'>
                                      {participant.group} &bull;{' '}
                                      {participant.category} &bull;{' '}
                                      {participant.gender === 'L' ? 'L' : 'P'}
                                    </span>
                                  </div>
                                  {participant.id === selectedId && (
                                    <Check aria-hidden />
                                  )}
                                </CommandItem>
                              ))}
                            </CommandGroup>
                            {participants.length === 20 && (
                              <p className='px-4 py-3 text-sm text-muted-foreground'>
                                Menampilkan 20 nama. Ketik nama lebih lengkap
                                untuk mempersempit pencarian.
                              </p>
                            )}
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className='grid grid-cols-2 gap-4 sm:gap-6'>
                <FormField
                  control={form.control}
                  name='tempGender'
                  render={({ field }) => (
                    <FormItem className='flex flex-col space-y-2'>
                      <FormLabel className='text-[15px] font-semibold text-foreground'>
                        Jenis Kelamin
                      </FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value || undefined}
                      >
                        <FormControl>
                          <SelectTrigger className='h-12 max-w-full rounded-lg border-border px-4 font-normal shadow-sm transition-colors hover:bg-muted'>
                            <SelectValue
                              placeholder='Pilih'
                              className='text-muted-foreground'
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className='rounded-lg border-border shadow-lg motion-reduce:animate-none'>
                          <SelectItem
                            value='L'
                            className='my-0.5 cursor-pointer rounded-lg py-2.5 font-medium'
                          >
                            Laki-laki
                          </SelectItem>
                          <SelectItem
                            value='P'
                            className='my-0.5 cursor-pointer rounded-lg py-2.5 font-medium'
                          >
                            Perempuan
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name='tempKelompok'
                  render={({ field }) => (
                    <FormItem className='flex flex-col space-y-2'>
                      <FormLabel className='text-[15px] font-semibold text-foreground'>
                        Kelompok
                      </FormLabel>
                      <Select
                        onValueChange={field.onChange}
                        value={field.value || undefined}
                        disabled={!!configuredKelompok}
                      >
                        <FormControl>
                          <SelectTrigger className='h-12 max-w-full rounded-lg border-border px-4 font-normal shadow-sm transition-colors hover:bg-muted'>
                            <SelectValue
                              placeholder='Pilih'
                              className='text-muted-foreground'
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent className='max-h-75 rounded-lg border-border shadow-lg motion-reduce:animate-none'>
                          {kelompokOptions.map((k) => (
                            <SelectItem
                              key={k}
                              value={k}
                              className='my-0.5 cursor-pointer rounded-lg py-2.5 font-medium'
                            >
                              {k}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name='tempKategori'
                render={({ field }) => (
                  <FormItem className='flex flex-col space-y-3.5'>
                    <FormLabel className='text-[15px] font-semibold text-foreground'>
                      Kategori
                    </FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        value={field.value || undefined}
                        aria-label='Kategori'
                        className='flex flex-wrap gap-x-6 gap-y-3'
                      >
                        {KATEGORI.flatMap((k) =>
                          !formConfig.allowedCategories ||
                          formConfig.allowedCategories.includes(k)
                            ? [
                                <FormItem
                                  key={k}
                                  className='group relative flex min-h-11 items-center gap-3 space-y-0'
                                >
                                  <FormControl>
                                    <RadioGroupItem
                                      value={k}
                                      className='relative z-10 h-4.5 w-4.5 border-input text-foreground shadow-sm'
                                    />
                                  </FormControl>
                                  <FormLabel className='flex-1 cursor-pointer py-2 text-[15px] font-medium text-foreground/90 transition-colors group-hover:text-foreground after:absolute after:inset-0'>
                                    {categoryLabel(k)}
                                  </FormLabel>
                                </FormItem>,
                              ]
                            : []
                        )}
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <div className='space-y-6'>
              <FormField
                control={form.control}
                name='status'
                render={({ field }) => (
                  <FormItem className='flex flex-col space-y-4 border-t border-border pt-6'>
                    <FormLabel className='text-[15px] font-semibold tracking-tight text-foreground'>
                      Konfirmasi Kehadiran
                    </FormLabel>
                    <FormControl>
                      <RadioGroup
                        disabled={isSubmitting}
                        onValueChange={field.onChange}
                        value={field.value || undefined}
                        aria-label='Konfirmasi Kehadiran'
                        className='flex flex-wrap gap-x-8 gap-y-4'
                      >
                        <FormItem className='group relative flex min-h-11 items-center gap-3 space-y-0'>
                          <FormControl>
                            <RadioGroupItem
                              value='hadir'
                              className='relative z-10 h-5 w-5 border-input text-foreground shadow-sm'
                            />
                          </FormControl>
                          <FormLabel className='flex-1 cursor-pointer py-2 text-[15px] font-bold text-foreground transition-colors group-hover:text-foreground after:absolute after:inset-0'>
                            Hadir
                          </FormLabel>
                        </FormItem>
                        <FormItem className='group relative flex min-h-11 items-center gap-3 space-y-0'>
                          <FormControl>
                            <RadioGroupItem
                              value='izin'
                              className='relative z-10 h-5 w-5 border-input text-foreground shadow-sm'
                            />
                          </FormControl>
                          <FormLabel className='flex-1 cursor-pointer py-2 text-[15px] font-bold text-foreground transition-colors group-hover:text-foreground after:absolute after:inset-0'>
                            Izin
                          </FormLabel>
                        </FormItem>
                      </RadioGroup>
                    </FormControl>
                    <LocationWarning
                      submitRef={submitRef}
                      venue={formConfig.venue}
                      error={warning}
                      close={() => setWarning(undefined)}
                      retry={() => void form.handleSubmit(onSubmit)()}
                    />
                    <LocationNotice
                      status={attendanceStatus}
                      venue={formConfig.venue}
                      submitting={isSubmitting}
                    />
                    <FormMessage role='alert' />
                  </FormItem>
                )}
              />

              {attendanceStatus === 'izin' && (
                <div className='animate-in space-y-6 pt-2 transition-[opacity,transform] duration-200 ease-out fade-in slide-in-from-top-2 motion-reduce:animate-none'>
                  <FormField
                    control={form.control}
                    name='permissionReason'
                    render={({ field }) => (
                      <FormItem className='flex flex-col space-y-2'>
                        <FormLabel className='text-[15px] font-semibold text-foreground'>
                          Alasan Izin
                        </FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value || undefined}
                        >
                          <FormControl>
                            <SelectTrigger className='h-12 max-w-full rounded-lg border-border px-4 font-normal shadow-sm transition-colors hover:bg-muted'>
                              <SelectValue
                                placeholder='Pilih Alasan'
                                className='text-muted-foreground'
                              />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className='rounded-lg border-border shadow-lg motion-reduce:animate-none'>
                            {PERMISSION_REASONS.map((r) => (
                              <SelectItem
                                key={r}
                                value={r}
                                className='my-0.5 cursor-pointer rounded-lg py-2.5 font-medium'
                              >
                                {r}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {permissionReason === 'Lainnya' && (
                    <FormField
                      control={form.control}
                      name='notes'
                      render={({ field }) => (
                        <FormItem className='flex animate-in flex-col space-y-2 transition-[opacity,transform] duration-200 ease-out fade-in slide-in-from-top-2 motion-reduce:animate-none'>
                          <FormLabel className='text-[15px] font-semibold text-foreground'>
                            Detail Izin{' '}
                            <span className='text-destructive'>*</span>
                          </FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder='Jelaskan alasan izin kamu...'
                              className='min-h-25 resize-none rounded-lg border-border p-4 shadow-sm transition-colors hover:bg-muted/50 focus:bg-transparent'
                              {...field}
                              value={field.value || ''}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                </div>
              )}
            </div>

            <div className='space-y-6 pt-4 sm:pt-6'>
              <div className='roll-submit flex items-end justify-between gap-3'>
                <LedgeCat resting={false} bottom />
                <Button
                  ref={submitRef}
                  type='submit'
                  aria-busy={isSubmitting}
                  className='h-11 rounded-xl bg-foreground px-8 text-[14px] font-semibold text-background shadow-md transition-[filter,background-color] hover:brightness-110 disabled:pointer-events-none disabled:opacity-50'
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <span className='flex items-center gap-2'>
                      <Loader2 className='h-4 w-4 animate-spin' />
                      <span>Menyimpan</span>
                    </span>
                  ) : (
                    'Submit'
                  )}
                </Button>
              </div>

              <div className='flex flex-col items-center gap-2 text-center'>
                <p className='text-[14px] text-muted-foreground'>
                  Belum terdaftar di sensus?
                </p>
                <a
                  href={registerUrl}
                  className='text-[15px] font-semibold text-foreground underline decoration-foreground underline-offset-3 transition-opacity hover:opacity-75'
                >
                  Daftar sebagai peserta baru
                </a>
              </div>
            </div>
          </form>
        </Form>
      </div>
    </article>
  )
}
