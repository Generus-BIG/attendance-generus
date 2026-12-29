import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ImagePlus,
  ImageOff,
  Search,
} from 'lucide-react'
import type { FormBanner } from '@/lib/schema'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { type Photo, searchPhotos } from '../banner-service'
import { PhotoCredit } from './photo-credit'

function PhotoResult({
  photo,
  selected,
  choose,
}: {
  photo: Photo
  selected: boolean
  choose: () => void
}) {
  const [failed, setFailed] = useState(false)
  return (
    <li className='min-w-0'>
      <button
        type='button'
        aria-pressed={selected}
        aria-label={
          'Use ' + (photo.alt || 'photo') + ' by ' + photo.banner.name
        }
        disabled={failed}
        onClick={choose}
        className='group relative flex aspect-[5/3] w-full items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
      >
        {failed ? (
          <span className='text-xs'>
            <ImageOff className='mx-auto mb-1 size-4' />
            Unavailable
          </span>
        ) : (
          <img
            className='size-full object-cover motion-safe:transition-transform motion-safe:group-hover:scale-105'
            src={photo.thumb}
            alt=''
            loading='lazy'
            onError={() => setFailed(true)}
          />
        )}
        {selected && (
          <span className='absolute top-2 right-2 rounded-full bg-background p-1 text-foreground'>
            <Check size={16} />
          </span>
        )}
      </button>
      <div className='mt-1 text-xs leading-relaxed text-muted-foreground'>
        <PhotoCredit english banner={photo.banner} />
      </div>
    </li>
  )
}

type Props = {
  editing?: boolean
  banner?: FormBanner
  disabled: boolean
  pending: boolean
  error: Error | null
  onSelect: (photo: Photo | null) => void
}
export function BannerPicker({
  editing = false,
  banner,
  disabled,
  pending,
  error,
  onSelect,
}: Props) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const search = useQuery({
    queryKey: ['form-banner', query, page],
    queryFn: ({ signal }) => searchPhotos(query, page, signal),
    enabled: open && !!query,
    retry: false,
    staleTime: 300000,
    refetchOnWindowFocus: false,
  })
  function find(subject: string) {
    const next = subject.trim()
    if (!next) return
    setInput(next)
    if (next === query && page === 1) {
      if (search.isError) void search.refetch()
      return
    }
    setQuery(next)
    setPage(1)
  }
  return (
    <section className='space-y-2' aria-label='Form banner'>
      <div className='flex items-center justify-between'>
        <h3 className='text-sm font-medium'>
          {editing ? 'Banner formulir' : 'Form banner'}
        </h3>
        {!editing && (
          <a
            href='#form-preview'
            className='py-2 text-sm underline underline-offset-4 lg:hidden'
          >
            View preview
          </a>
        )}
      </div>
      <div className='flex flex-wrap items-center gap-3 rounded-xl border p-3'>
        {banner && !pending && (
          <img
            alt=''
            src={banner.url}
            className='h-14 w-20 rounded-lg object-cover'
          />
        )}
        <div className='min-w-28 flex-1 text-xs leading-relaxed text-muted-foreground'>
          {banner ? (
            <PhotoCredit banner={banner} english />
          ) : (
            <>
              <p className='text-sm font-medium text-foreground'>
                {editing ? 'Ilustrasi senja' : 'Twilight illustration'}
              </p>
              {editing
                ? 'Gunakan ilustrasi atau pilih foto Unsplash.'
                : 'Keep the artwork or choose a photo.'}
            </>
          )}
        </div>
        <div className='flex flex-wrap gap-1'>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button
                type='button'
                variant='outline'
                disabled={disabled}
                aria-disabled={pending}
                onClick={(event) => {
                  if (pending) event.preventDefault()
                }}
                className='min-h-10 aria-disabled:opacity-60'
              >
                <ImagePlus />
                {editing
                  ? banner
                    ? 'Ganti foto'
                    : 'Pilih foto'
                  : banner
                    ? 'Change photo'
                    : 'Choose photo'}
              </Button>
            </DialogTrigger>
            <DialogContent className='flex max-h-[88dvh] min-w-0 flex-col gap-4 overflow-hidden p-4 sm:max-w-3xl sm:p-6'>
              <DialogHeader className='pr-6 text-left'>
                <DialogTitle>Choose a banner</DialogTitle>
                <DialogDescription>
                  Search Unsplash for a landscape photo.
                </DialogDescription>
              </DialogHeader>
              <div className='flex gap-2'>
                <Input
                  type='search'
                  aria-label='Search Unsplash'
                  maxLength={100}
                  placeholder='Mountains, a mosque, the sea…'
                  className='h-11 min-w-0 text-base'
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault()
                      find(input)
                    }
                  }}
                />
                <Button
                  type='button'
                  className='h-11'
                  aria-label='Search'
                  disabled={!input.trim()}
                  onClick={() => find(input)}
                >
                  <Search />
                  <span className='hidden sm:inline'>Search</span>
                </Button>
              </div>
              {!query ? (
                <div className='flex flex-wrap gap-2 pb-2'>
                  {['Mosque', 'Sunset', 'Forest', 'Mountains'].map(
                    (subject) => (
                      <Button
                        key={subject}
                        type='button'
                        variant='secondary'
                        onClick={() => find(subject)}
                        className='min-h-10 rounded-full'
                      >
                        {subject}
                      </Button>
                    )
                  )}
                </div>
              ) : search.isFetching ? (
                <div
                  role='status'
                  className='grid grid-cols-2 gap-3 overflow-hidden sm:grid-cols-3'
                >
                  <span className='sr-only'>Searching Unsplash…</span>
                  {Array.from({ length: 6 }, (_, i) => (
                    <div
                      key={i}
                      className='aspect-[5/3] rounded-lg bg-muted motion-safe:animate-pulse'
                    />
                  ))}
                </div>
              ) : search.isError ? (
                <div role='alert' className='space-y-3 text-sm'>
                  <p>{search.error.message}</p>
                  <Button
                    type='button'
                    variant='outline'
                    onClick={() => search.refetch()}
                  >
                    Try again
                  </Button>
                </div>
              ) : (
                <div
                  key={query + page}
                  className='min-h-0 overflow-y-auto overscroll-contain p-1'
                >
                  {search.data?.photos.length ? (
                    <ul className='grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4'>
                      {search.data.photos.map((photo) => (
                        <PhotoResult
                          key={photo.banner.id}
                          photo={photo}
                          selected={banner?.id === photo.banner.id}
                          choose={() => {
                            setOpen(false)
                            if (banner?.id !== photo.banner.id) onSelect(photo)
                          }}
                        />
                      ))}
                    </ul>
                  ) : (
                    <p
                      role='status'
                      className='py-8 text-center text-sm text-muted-foreground'
                    >
                      No photos for “{query}”. Try another subject.
                    </p>
                  )}
                </div>
              )}
              {query && (page > 1 || search.data?.more) && (
                <div className='flex items-center justify-between gap-2 border-t pt-3'>
                  <Button
                    type='button'
                    variant='outline'
                    className='min-h-10'
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    <ArrowLeft />
                    Back
                  </Button>
                  <span
                    aria-live='polite'
                    className='text-sm text-muted-foreground'
                  >
                    Page {page}
                  </span>
                  <Button
                    type='button'
                    variant='outline'
                    className='min-h-10'
                    disabled={!search.data?.more}
                    onClick={() => setPage(page + 1)}
                  >
                    Next
                    <ArrowRight />
                  </Button>
                </div>
              )}
            </DialogContent>
          </Dialog>
          {banner && (
            <Button
              type='button'
              variant='ghost'
              className='min-h-10'
              disabled={disabled || pending}
              onClick={() => onSelect(null)}
            >
              {editing ? 'Hapus foto' : 'Remove'}
            </Button>
          )}
        </div>
      </div>
      {pending && (
        <p role='status' className='text-sm text-muted-foreground'>
          Applying photo…
        </p>
      )}
      {error && (
        <p role='alert' className='text-sm text-destructive'>
          Banner unchanged. {error.message}
        </p>
      )}
    </section>
  )
}
