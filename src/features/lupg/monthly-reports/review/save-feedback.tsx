import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { type AutosaveEntry, type ReviewAutosave } from './autosave'

export function SaveFeedback({
  entry,
  queue,
  scope,
  id,
}: {
  entry?: AutosaveEntry
  queue: ReviewAutosave
  scope: string
  id: string
}) {
  if (!entry) return null
  const invalid = entry.status === 'invalid'
  const failed = entry.status === 'error'
  const label = invalid
    ? entry.message
    : failed
      ? 'Gagal disimpan'
      : entry.status === 'saved'
        ? 'Tersimpan'
        : 'Menyimpan…'

  return (
    <div className='flex flex-wrap items-center gap-x-1 text-xs'>
      <span
        id={id}
        role='status'
        title={failed ? entry.message : undefined}
        className={cn(
          invalid || failed ? 'text-destructive' : 'text-muted-foreground'
        )}
      >
        {label}
      </span>
      {failed && (
        <Button
          type='button'
          variant='link'
          size='sm'
          className='h-auto p-0 text-xs'
          onClick={() => void queue.retry(scope)}
        >
          Coba lagi
        </Button>
      )}
    </div>
  )
}
