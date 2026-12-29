import { useState } from 'react'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Modal, Pick } from './controls'
import { displayCode, type EventData, type Division, type Mode } from './model'

export type ExportSource = { event: EventData; mode: Mode; doc: Division }
export function ExportGroups(source: ExportSource) {
  const { doc, mode, event } = source
  const [open, show] = useState(false)
  const [code, select] = useState('')
  const [busy, set] = useState(false)
  return (
    <>
      <Button
        variant='outline'
        onClick={() => {
          select('')
          show(true)
        }}
      >
        <Download />
        Export PDF
      </Button>
      {open && (
        <Modal
          close={() => show(false)}
          title='Export group sheets'
          desc={
            (event.boards[mode].draft ? 'Draft' : 'Published') +
            ' assignments, including PICs, members and any GPN discussion materials. Share with facilitators only.'
          }
        >
          <Pick
            aria-label='Groups to export'
            value={code}
            onChange={(x) => select(x.target.value)}
          >
            <option value=''>All groups, one per page</option>
            {doc.codes.map((c) => (
              <option key={c} value={c}>
                {displayCode(mode, c)}
              </option>
            ))}
          </Pick>
          <Button
            disabled={busy || (!!code && !doc.codes.includes(code))}
            onClick={async () => {
              set(true)
              try {
                const { groupPdf } = await import('./group-pdf')
                groupPdf(source, code)
                show(false)
              } catch {
                toast.error('Could not export group sheets. Try again.')
              } finally {
                set(false)
              }
            }}
          >
            {busy ? 'Preparing…' : 'Download PDF'}
          </Button>
        </Modal>
      )}
    </>
  )
}
