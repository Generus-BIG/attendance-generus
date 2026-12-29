import { useState } from 'react'
import { BookOpen, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { type Material } from './model'

const empty = { caseStudy: '', questions: '' }
export function MaterialEditor({
  code,
  value = empty,
  save,
  expanded = false,
}: {
  code: string
  value?: Material
  save?: (data: Material) => Promise<boolean>
  expanded?: boolean
}) {
  const [draft, edit] = useState<{ initial: Material; data: Material }>()
  const [pending, busy] = useState(false)
  const current = draft?.data ?? value
  const stale =
    draft &&
    (draft.initial.caseStudy !== value.caseStudy ||
      draft.initial.questions !== value.questions)
  const ready = value.caseStudy.trim() && value.questions.trim()
  return (
    <details
      className='group/material border-t text-sm'
      open={expanded || undefined}
    >
      <summary className='flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-2 hover:bg-muted/50'>
        <BookOpen className='size-4' />
        {expanded ? code + ' · ' : ''}GPN materials
        <span className='ms-auto text-xs text-muted-foreground'>
          {draft
            ? 'Unsaved'
            : ready
              ? 'Complete'
              : value.caseStudy || value.questions
                ? 'Partial'
                : 'Empty'}
        </span>
        <ChevronDown className='size-4 group-open/material:rotate-180' />
      </summary>
      <div className='grid gap-3 p-3 pt-1'>
        {(['caseStudy', 'questions'] as const).map((k) => (
          <label key={k} className='grid gap-1.5 font-medium'>
            {k === 'caseStudy' ? 'Case study' : 'Discussion questions'}
            <Textarea
              className='min-h-24 font-normal'
              maxLength={5000}
              readOnly={!save || pending}
              placeholder={
                save
                  ? k === 'caseStudy'
                    ? 'Describe the situation…'
                    : 'One question per line…'
                  : 'Not added yet'
              }
              value={current[k]}
              onChange={(e) =>
                edit({
                  initial: draft?.initial ?? value,
                  data: { ...current, [k]: e.target.value },
                })
              }
            />
          </label>
        ))}
        {stale && (
          <p role='alert'>
            Someone else changed this material. Copy your edits before loading
            the latest version.
          </p>
        )}
        {save && (
          <div className='flex flex-wrap items-center gap-2'>
            <Button
              disabled={!draft || pending || !!stale}
              onClick={async () => {
                busy(true)
                try {
                  if (await save(current)) edit(undefined)
                } finally {
                  busy(false)
                }
              }}
            >
              Save material
            </Button>
            {draft && (
              <Button
                variant='ghost'
                disabled={pending}
                onClick={() => edit(undefined)}
              >
                {stale ? 'Load latest' : 'Cancel'}
              </Button>
            )}
          </div>
        )}
      </div>
    </details>
  )
}
