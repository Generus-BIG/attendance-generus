import { useState } from 'react'
import { Eye, EyeOff, ListFilter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { type Slide } from './slides'
import { type PrivateDeck } from './use-private-deck'

export function SlideVisibilityButton({
  slide,
  visible,
  disabled,
  onToggle,
}: {
  slide: Slide
  visible: boolean
  disabled: boolean
  onToggle: () => void
}) {
  const label = `${visible ? 'Sembunyikan' : 'Tampilkan'} ${slide.title}`
  return (
    <Button
      type='button'
      variant='ghost'
      size='icon'
      className='size-10 shrink-0'
      aria-label={label}
      title={disabled ? 'Minimal satu slide harus tayang' : label}
      disabled={disabled}
      onClick={onToggle}
    >
      {visible ? <Eye /> : <EyeOff />}
    </Button>
  )
}

export function SlideManager({
  deck,
  onJump,
  onToggle,
}: {
  deck: PrivateDeck
  onJump?: (slide: Slide) => void
  onToggle?: (slide: Slide, visible: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const matches = deck.catalog.filter((slide) =>
    slide.title
      .toLocaleLowerCase('id')
      .includes(search.trim().toLocaleLowerCase('id'))
  )
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setSearch('')
      }}
    >
      <PopoverTrigger asChild>
        <Button variant='outline' size='sm' disabled={!deck.totalSlides}>
          <ListFilter />
          Atur slide
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        container={
          typeof document === 'undefined'
            ? undefined
            : document.fullscreenElement
        }
        aria-label='Atur slide'
        className='w-80 max-w-[calc(100vw-2rem)]'
        data-presentation-no-navigation
      >
        <Input
          aria-label='Cari judul slide'
          placeholder='Cari judul slide'
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <p className='my-2 text-xs text-muted-foreground' role='status'>
          {deck.slides.length} dari {deck.totalSlides} slide akan tayang
        </p>
        <ul className='max-h-[min(50dvh,26rem)] overflow-y-auto'>
          {matches.map((slide) => {
            const visible = deck.slides.some(
              (active) => active.key === slide.key
            )
            return (
              <li
                key={slide.key}
                className='flex items-center justify-between gap-2 border-t py-1 text-sm'
              >
                {slide.photos && (
                  <div className='flex shrink-0 gap-0.5'>
                    {slide.photos.map(
                      (photo) =>
                        photo.signedUrl && (
                          <img
                            key={photo.id}
                            className='h-9 w-9 rounded object-cover'
                            loading='lazy'
                            src={photo.signedUrl}
                            alt={photo.caption ?? 'Foto kegiatan'}
                          />
                        )
                    )}
                  </div>
                )}
                <div className='min-w-0 flex-1'>
                  {onJump && visible ? (
                    <button
                      className='min-h-10 text-start hover:underline'
                      onClick={() => {
                        onJump(slide)
                        setSearch('')
                        setOpen(false)
                      }}
                    >
                      {slide.title}
                    </button>
                  ) : (
                    <span>{slide.title}</span>
                  )}
                  {!visible && (
                    <small className='block text-muted-foreground'>
                      Disembunyikan
                    </small>
                  )}
                </div>
                <SlideVisibilityButton
                  slide={slide}
                  visible={visible}
                  disabled={visible && deck.slides.length === 1}
                  onToggle={() =>
                    (onToggle ?? deck.setVisible)(slide, !visible)
                  }
                />
              </li>
            )
          })}
        </ul>
        {!matches.length && (
          <p className='py-3 text-sm'>Judul slide tidak ditemukan.</p>
        )}
      </PopoverContent>
    </Popover>
  )
}
