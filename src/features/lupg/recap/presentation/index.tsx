import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { PresentationPlayer } from './player'
import { privatePresentationPositionKey } from './position'
import { usePrivateDeck } from './use-private-deck'

interface Props {
  monthKey: string
  kelompokFilter?: string
}

export function Presentation(props: Props) {
  const navigate = useNavigate()

  return (
    <PresentationLoader
      {...props}
      onExit={() =>
        navigate({
          to: '/admin/lupg/presentation',
          search: {
            month: props.monthKey,
            ...(props.kelompokFilter ? { kelompok: props.kelompokFilter } : {}),
          },
        })
      }
    />
  )
}

function PresentationLoader({
  monthKey,
  kelompokFilter,
  onExit,
}: Props & { onExit: () => void }) {
  const deck = usePrivateDeck(monthKey, kelompokFilter, { live: true })
  const { query, slides, selectedData, userId } = deck
  const data = query.data
  const positionKey = privatePresentationPositionKey(
    userId,
    monthKey,
    kelompokFilter
  )

  if (query.isLoadingError) {
    return (
      <div
        className='fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background p-6'
        role='alert'
      >
        <p>
          Presentasi gagal dimuat. Periksa koneksi dan akses laporan, lalu coba
          lagi.
        </p>
        <div className='flex gap-2'>
          <Button onClick={() => query.refetch()} disabled={query.isFetching}>
            Coba lagi
          </Button>
          <Button variant='outline' onClick={onExit}>
            Kembali
          </Button>
        </div>
      </div>
    )
  }

  return (
    <PresentationPlayer
      monthKey={monthKey}
      key={positionKey ?? JSON.stringify([monthKey, kelompokFilter])}
      positionKey={positionKey}
      deck={deck}
      slides={slides}
      isLoading={query.isLoading}
      onExit={onExit}
      onExport={
        data && selectedData
          ? async (palette, onProgress, fullDeck) => {
              const { exportPresentationPptx } =
                await import('./pptx/export-presentation-pptx')
              return exportPresentationPptx(fullDeck ? data : selectedData, {
                palette,
                onProgress,
              })
            }
          : undefined
      }
    />
  )
}
